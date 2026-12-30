"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RecipeCosts } from "@/components/recipe-costs";
import { RecipeEditor } from "@/components/recipe-editor";
import { RefreshIcon } from "@/components/icons";
import { Card, Loading, PageHead, Stat, Stepper } from "@/components/ui";
import { sendJson, useApi } from "@/lib/client/fetch";
import { formatDate, formatTimestamp, formatUsd, pluralize, wallNow } from "@/lib/format";
import type { RecipeRecord } from "@/lib/recipes/validation";

export function RecipeDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data, error, loading, setData } = useApi<{ recipe: RecipeRecord }>(`/api/recipes/${id}`);
  const [servings, setServings] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const cookApi = useApi<{ cooked: { count: number; lastAt: string | null } }>(`/api/recipes/${id}/cook`);
  const [cookNote, setCookNote] = useState("");
  const [cooking, setCooking] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recipe = data?.recipe;

  useEffect(() => {
    if (recipe && servings === null) setServings(recipe.servings);
  }, [recipe, servings]);

  function changeServings(n: number) {
    setServings(n);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void sendJson<{ recipe: RecipeRecord }>(`/api/recipes/${id}`, "PATCH", { servings: n }).then((d) => setData(d));
    }, 500);
  }

  async function refresh() {
    setRefreshing(true);
    try {
      setData(await sendJson<{ recipe: RecipeRecord }>(`/api/recipes/${id}`, "PATCH", { refresh: true }));
    } finally {
      setRefreshing(false);
    }
  }

  /** "I made this": take what the recipe uses out of the pantry. */
  async function cooked() {
    setCooking(true);
    try {
      const res = await sendJson<{ used: number; cooked: { count: number; lastAt: string | null } }>(
        `/api/recipes/${id}/cook`,
        "POST",
        { usedAt: new Date(wallNow()).toISOString() }
      );
      cookApi.setData({ cooked: res.cooked });
      setCookNote(
        res.used
          ? `Took ${pluralize(res.used, "ingredient")} out of your pantry.`
          : "None of these ingredients came from your receipts, so your pantry didn't change."
      );
    } catch (e) {
      setCookNote(e instanceof Error ? e.message : "Couldn't record that");
    } finally {
      setCooking(false);
    }
  }

  async function undoCooked() {
    setCooking(true);
    try {
      const res = await sendJson<{ cooked: { count: number; lastAt: string | null } }>(`/api/recipes/${id}/cook`, "DELETE");
      cookApi.setData({ cooked: res.cooked });
      setCookNote("Undone; those ingredients are back in your pantry.");
    } finally {
      setCooking(false);
    }
  }

  async function remove() {
    if (!recipe || !window.confirm(`Delete “${recipe.name}”? This can't be undone.`)) return;
    try {
      await sendJson(`/api/recipes/${id}`, "DELETE");
      router.push("/recipes");
    } catch (e) {
      setCookNote(e instanceof Error ? e.message : "Could not delete the recipe");
    }
  }

  if (loading && !data) return <Loading />;
  if (error || !recipe) {
    return (
      <div className="page">
        <div className="alert alert-error">{error ?? "Recipe not found"}</div>
        <Link href="/recipes" className="btn">
          Back to recipes
        </Link>
      </div>
    );
  }
  if (editing) {
    return (
      <RecipeEditor
        recipe={recipe}
        onCancel={() => setEditing(false)}
        onSaved={(r) => {
          setData({ recipe: r });
          setServings(r.servings);
          setEditing(false);
        }}
      />
    );
  }

  const e = recipe.estimate;
  const n = servings ?? recipe.servings;
  const fromReceipts = e?.ingredients.filter((x) => x.source?.kind === "purchase").length ?? 0;

  return (
    <div className="page">
      <PageHead
        title={recipe.name}
        sub={
          recipe.sourceUrl ? (
            <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
              {new URL(recipe.sourceUrl).hostname.replace(/^www\./, "")}
            </a>
          ) : (
            <Link href="/recipes">All recipes</Link>
          )
        }
        actions={
          <>
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button type="button" className="btn btn-ghost btn-danger" onClick={remove}>
              Delete
            </button>
          </>
        }
      />

      <Card>
        <div className="serving-hero">
          <div>
            <div className="eyebrow">Cost per serving</div>
            <div className="hero-figure">{e ? formatUsd(Math.round(e.totalCents / n)) : "—"}</div>
            {e ? null : <div className="hero-delta">Not priced yet</div>}
          </div>
          <div className="field">
            Servings
            <Stepper label="Servings" value={n} onChange={changeServings} />
          </div>
        </div>
        <div className="made-row">
          <button type="button" className="btn btn-primary" onClick={cooked} disabled={cooking}>
            I made this
          </button>
          <span className="muted small">
            {cookApi.data?.cooked.count
              ? `Made ${cookApi.data.cooked.count}×, last on ${formatDate(cookApi.data.cooked.lastAt!)}`
              : "Takes what it uses out of your pantry."}
          </span>
          {cookApi.data?.cooked.count ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={undoCooked} disabled={cooking}>
              Undo last
            </button>
          ) : null}
        </div>
        {cookNote ? (
          <p className="small" style={{ marginTop: 10 }} role="status">
            {cookNote}
          </p>
        ) : null}
      </Card>

      {e ? (
        <>
          <div className="stat-grid">
            <Stat label="Whole recipe" value={formatUsd(e.totalCents)} />
            <Stat label="From your receipts" value={`${fromReceipts} of ${e.ingredients.filter((x) => !x.line.optional).length}`} />
            <Stat label="Optional extras" value={e.optionalCents ? formatUsd(e.optionalCents) : "—"} note="not in the total" />
            <Stat label="Priced" value={formatTimestamp(e.estimatedAt, false)} note={e.usedGemini ? "with Gemini estimates" : "built-in prices"} />
          </div>
          {e.unpriced ? (
            <div className="alert">
              {e.unpriced} ingredient{e.unpriced === 1 ? "" : "s"} couldn&apos;t be priced and aren&apos;t in the total. Add a weight
              (like “200 g”) to the line and save again.
            </div>
          ) : null}
          <Card
            title="Where the cost goes"
            sub="From your receipts where possible, otherwise typical Trader Joe's and Safeway prices."
            actions={
              <button type="button" className="btn btn-sm" onClick={refresh} disabled={refreshing}>
                <RefreshIcon size={16} /> {refreshing ? "Pricing…" : "Refresh prices"}
              </button>
            }
          >
            <RecipeCosts estimate={e} />
          </Card>
        </>
      ) : null}
    </div>
  );
}
