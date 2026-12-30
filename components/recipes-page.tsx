"use client";

import Link from "next/link";
import { BookIcon, PlusIcon } from "@/components/icons";
import { Card, Empty, Loading, PageHead } from "@/components/ui";
import { useApi } from "@/lib/client/fetch";
import { formatUsd, pluralize } from "@/lib/format";
import type { RecipeRecord } from "@/lib/recipes/validation";

export function RecipesPage() {
  const { data, loading, error } = useApi<{ recipes: RecipeRecord[] }>("/api/recipes");
  if (loading && !data) return <Loading />;
  const recipes = data?.recipes ?? [];

  return (
    <div className="page">
      <PageHead
        title="Recipes"
        sub="What a dish costs to make, from your own receipts and local store prices."
        actions={
          <Link href="/recipes/new" className="btn btn-primary">
            <PlusIcon size={18} /> New recipe
          </Link>
        }
      />
      {error ? <div className="alert alert-error">{error}</div> : null}
      {recipes.length === 0 ? (
        <Card>
          <Empty icon={<BookIcon />} title="No recipes yet">
            <p>Paste an ingredient list (or a CSV of items and weights) to see what it costs per serving.</p>
            <Link href="/recipes/new" className="btn btn-primary">
              Add a recipe
            </Link>
          </Empty>
        </Card>
      ) : (
        <div className="grid-3">
          {recipes.map((r) => {
            const e = r.estimate;
            const fromReceipts = e?.ingredients.filter((x) => x.source?.kind === "purchase").length ?? 0;
            return (
              <Link key={r.id} href={`/recipes/${r.id}`} className="card recipe-card">
                <div>
                  <div className="card-title">{r.name}</div>
                  <div className="card-sub">
                    Serves {r.servings} · {pluralize(e?.ingredients.length ?? 0, "ingredient")}
                  </div>
                </div>
                <div>
                  <div className="eyebrow">Per serving</div>
                  <div style={{ fontSize: 34, fontWeight: 760, letterSpacing: "-0.03em" }}>
                    {e ? formatUsd(Math.round(e.totalCents / r.servings)) : "—"}
                  </div>
                  <div className="muted small">{e ? `${formatUsd(e.totalCents)} for the whole recipe` : "Not priced yet"}</div>
                </div>
                <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
                  {fromReceipts ? <span className="badge badge-accent">{fromReceipts} from your receipts</span> : null}
                  {e?.unpriced ? <span className="badge badge-warn">{e.unpriced} not priced</span> : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
