import { z } from "zod";
import { askGemini, geminiConfigured, jsonArrayIn } from "@/lib/gemini";
import { candidatePurchases, type Candidate, type Purchase } from "@/lib/recipes/match";
import { parseIngredients, type RecipeLine } from "@/lib/recipes/parse";
import { builtinPrice, type StorePrice } from "@/lib/recipes/staples";

export type CostSource =
  | {
      kind: "purchase";
      purchaseId: string;
      label: string;
      priceCents: number;
      packageGrams: number;
      /** True when the purchase's size was estimated rather than printed or looked up. */
      packageEstimated: boolean;
      purchasedAt: string;
    }
  | ({ kind: "store"; by: "gemini" | "builtin" } & StorePrice);

export interface IngredientCost {
  line: RecipeLine;
  /** Grams the recipe uses. */
  grams: number | null;
  gramsFrom: "recipe" | "converted" | "estimated" | null;
  costCents: number | null;
  source: CostSource | null;
}

export interface RecipeEstimate {
  ingredients: IngredientCost[];
  /** Cost of everything except optional lines, in cents. */
  totalCents: number;
  optionalCents: number;
  /** Lines that couldn't be priced. */
  unpriced: number;
  usedGemini: boolean;
  estimatedAt: string;
}

const geminiRow = z.object({
  i: z.number().int(),
  match: z.string().nullable().optional(),
  purchase_grams: z.number().nullable().optional(),
  grams: z.number().nullable().optional(),
  store: z
    .object({ store: z.string(), package: z.string(), price: z.number(), package_grams: z.number() })
    .nullable()
    .optional()
});
type GeminiRow = z.infer<typeof geminiRow>;

const positive = (n: number | null | undefined) => (typeof n === "number" && n > 0 && n < 1e7 ? n : null);
const day = (iso: string) => iso.slice(0, 10);

export function recipePrompt(lines: RecipeLine[], candidates: Candidate[][], ids: Map<string, string>): string {
  const shortId = (p: Purchase) => [...ids.entries()].find(([, id]) => id === p.id)?.[0] ?? "";
  const rows = lines.map((line, i) => {
    const used = line.grams !== null ? `${Math.round(line.grams)} g` : "NEED GRAMS";
    const options = candidates[i].length
      ? candidates[i]
          .map(({ purchase: p }) => {
            const size = p.grams ? `${p.grams} g` : "size unknown";
            return `${shortId(p)}: ${p.productName || p.name} ("${p.name}"), $${(p.priceCents / 100).toFixed(2)}, ${size}, bought ${day(p.purchasedAt)}`;
          })
          .join("; ")
      : "none";
    return `${i}. ${line.raw} | ${used} | ${options}`;
  });
  return `You are costing a home recipe for a cook in Berkeley, California (San Francisco Bay Area).

For each ingredient, reply with:
- "match": the id of the cook's own purchase that is the same ingredient, or null. Brand and small differences don't matter ("white sugar" is fine for "granulated sugar", "salted butter" for "unsalted butter"), but a different ingredient is not a match ("corn flour" is not "all-purpose flour", "lemon extract" is not "vanilla extract").
- "purchase_grams": if the purchase you matched says "size unknown", your best estimate of its total weight in grams; otherwise null.
- "grams": for lines marked NEED GRAMS, the weight in grams of the amount the recipe uses; otherwise null.
- "store": what this ingredient usually costs at Trader Joe's or Safeway in Berkeley, for the smallest package a home cook would normally buy: {"store": "Trader Joe's" or "Safeway", "package": "4 lb bag", "price": 4.49, "package_grams": 1814}. Always fill this in, even when there is a match.

Reply with only a JSON array, one object per ingredient, in order:
[{"i": 0, "match": "p1" or null, "purchase_grams": null, "grams": null, "store": {...}}]

Ingredients (line as written | weight the recipe uses | the cook's purchases that might match):
${rows.join("\n")}`;
}

function parseRows(text: string, count: number): Array<GeminiRow | null> {
  const rows: Array<GeminiRow | null> = Array.from({ length: count }, () => null);
  for (const raw of jsonArrayIn(text) ?? []) {
    const row = geminiRow.safeParse(raw);
    if (row.success && row.data.i >= 0 && row.data.i < count) rows[row.data.i] = row.data;
  }
  return rows;
}

/**
 * Cost a recipe from its ingredient text. Each ingredient is priced from your own most fitting purchase
 * (price per gram of what you bought), or else from a typical local store price. All arithmetic is done
 * here; Gemini, when configured, only picks matches and supplies estimates.
 */
export async function estimateRecipe(text: string, purchases: Purchase[]): Promise<RecipeEstimate> {
  const lines = parseIngredients(text);
  const candidates = lines.map((line) => candidatePurchases(line.name, purchases));

  const ids = new Map<string, string>();
  candidates.flat().forEach(({ purchase }) => {
    if (![...ids.values()].includes(purchase.id)) ids.set(`p${ids.size + 1}`, purchase.id);
  });

  let rows: Array<GeminiRow | null> = lines.map(() => null);
  let usedGemini = false;
  if (geminiConfigured() && lines.length) {
    try {
      rows = parseRows(await askGemini(recipePrompt(lines, candidates, ids)), lines.length);
      usedGemini = rows.some(Boolean);
    } catch (error) {
      console.warn("Recipe costing with Gemini failed:", error instanceof Error ? error.message : error);
    }
  }

  const ingredients = lines.map((line, i): IngredientCost => {
    const row = rows[i];
    const grams = line.grams ?? positive(row?.grams);
    const gramsFrom = line.grams !== null ? line.gramsFrom : grams !== null ? "estimated" : null;

    // Your own purchase: the one Gemini picked, else a word-for-word match of known weight. Its cost is
    // plain math: what you paid for it, divided by the weight you bought, times the weight the recipe uses.
    let source: CostSource | null = null;
    const pickedId = row?.match ? ids.get(row.match) : undefined;
    const picked = pickedId ? candidates[i].find((c) => c.purchase.id === pickedId) : undefined;
    const sure = candidates[i].find((c) => c.sure && c.purchase.grams);
    for (const candidate of [picked, sure]) {
      if (!candidate || source) continue;
      const p = candidate.purchase;
      const packageGrams = p.grams ?? (candidate === picked ? positive(row?.purchase_grams) : null);
      if (packageGrams) {
        source = {
          kind: "purchase",
          purchaseId: p.id,
          label: p.productName || p.name,
          priceCents: p.priceCents,
          packageGrams,
          packageEstimated: !p.grams,
          purchasedAt: p.purchasedAt
        };
      }
    }
    if (!source && row?.store && positive(row.store.price) && positive(row.store.package_grams)) {
      source = {
        kind: "store",
        by: "gemini",
        store: row.store.store.slice(0, 40),
        packageText: row.store.package.slice(0, 60),
        priceCents: Math.round(row.store.price * 100),
        packageGrams: row.store.package_grams
      };
    }
    if (!source) {
      const builtin = builtinPrice(line.name);
      if (builtin) source = { kind: "store", by: "builtin", ...builtin };
    }

    const costCents =
      grams !== null && source ? Math.max(1, Math.round((source.priceCents * grams) / source.packageGrams)) : null;
    return { line, grams, gramsFrom, costCents, source };
  });

  const sum = (list: IngredientCost[]) => list.reduce((s, x) => s + (x.costCents ?? 0), 0);
  return {
    ingredients,
    totalCents: sum(ingredients.filter((x) => !x.line.optional)),
    optionalCents: sum(ingredients.filter((x) => x.line.optional)),
    unpriced: ingredients.filter((x) => !x.line.optional && x.costCents === null).length,
    usedGemini,
    estimatedAt: new Date().toISOString()
  };
}
