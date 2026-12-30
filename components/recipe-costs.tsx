import { formatDate, formatUsd } from "@/lib/format";
import type { IngredientCost, RecipeEstimate } from "@/lib/recipes/estimate";

function gramsText(x: IngredientCost): string | null {
  if (x.grams === null) return null;
  const g = x.grams >= 100 ? Math.round(x.grams) : Math.round(x.grams * 10) / 10;
  return `${x.gramsFrom === "recipe" ? "" : "≈"}${g} g`;
}

function sourceText(x: IngredientCost): string {
  const s = x.source;
  if (!s) return x.line.optional ? "Optional, not counted" : "Couldn't price this";
  if (s.kind === "purchase") {
    return `Your receipt, ${formatDate(s.purchasedAt)}: ${s.label} ${formatUsd(s.priceCents)}${s.packageEstimated ? " (size guessed)" : ""}`;
  }
  return `Est. ${s.store}: ${s.packageText} ${formatUsd(s.priceCents)}${s.by === "builtin" ? " (built-in price)" : ""}`;
}

/** Each ingredient's cost, with a bar for its share of the total and where the price came from. */
export function RecipeCosts({ estimate }: { estimate: RecipeEstimate }) {
  const max = Math.max(1, ...estimate.ingredients.map((x) => x.costCents ?? 0));
  return (
    <div>
      {estimate.ingredients.map((x, i) => (
        <div className="cost-row" key={`${x.line.raw}-${i}`} data-optional={x.line.optional}>
          <div style={{ minWidth: 0 }}>
            <div className="cost-name">{x.line.name}</div>
            <div className="cost-line">{x.line.raw}</div>
          </div>
          <div className="cost-value">
            {x.costCents === null ? "—" : formatUsd(x.costCents)}
            <small>{gramsText(x) ?? ""}</small>
          </div>
          <div className="cost-share">
            <div className="hbar-track">
              <div className="hbar-fill" style={{ width: `${((x.costCents ?? 0) / max) * 100}%`, minWidth: x.costCents ? 3 : 0 }} />
            </div>
            <span className="cost-source">{sourceText(x)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
