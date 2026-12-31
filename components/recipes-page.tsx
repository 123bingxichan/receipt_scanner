"use client";

import Link from "next/link";
import { BookIcon, PlusIcon } from "@/components/icons";
import { Card, Empty, LoadFailed, Loading, PageHead } from "@/components/ui";
import { useApi } from "@/lib/client/fetch";
import { formatUsd, pluralize } from "@/lib/format";
import type { RecipeRecord } from "@/lib/recipes/validation";

export function RecipesPage() {
  const { data, loading, error, reload } = useApi<{ recipes: RecipeRecord[] }>("/api/recipes");
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadFailed title="Recipes" what="recipes" error={error} onRetry={reload} />;
  const recipes = data?.recipes ?? [];

  return (
    <div className="page">
      <PageHead
        title="Recipes"
        sub="What each dish costs to make."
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
        <div className="grid-2">
          {recipes.map((r) => {
            const e = r.estimate;
            const fromReceipts = e?.ingredients.filter((x) => x.source?.kind === "purchase").length ?? 0;
            return (
              <Link key={r.id} href={`/recipes/${r.id}`} className="card recipe-card">
                <div className="list-main">
                  <h2 className="card-title">{r.name}</h2>
                  <div className="card-sub">
                    Serves {r.servings} · {pluralize(e?.ingredients.length ?? 0, "ingredient")}
                  </div>
                  <div className="card-sub">
                    {e ? `${formatUsd(e.totalCents)} for the whole recipe` : "Not priced yet"}
                    {fromReceipts ? ` · ${fromReceipts} from your receipts` : ""}
                  </div>
                  {e?.unpriced ? <span className="badge badge-warn">{e.unpriced} not priced</span> : null}
                </div>
                <div className="recipe-cost">
                  <div className="figure">{e ? formatUsd(Math.round(e.totalCents / r.servings)) : "—"}</div>
                  <div className="card-sub">per serving</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
