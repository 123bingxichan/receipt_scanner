import { z } from "zod";
import { askGemini, geminiConfigured, geminiSearchOn, jsonArrayIn } from "@/lib/gemini";
import { shortNameFor } from "@/lib/items/short-name";
import type { ItemCategory } from "@/lib/types";

/** What a receipt line really is: "TALAVERA OAXACA" -> Oaxaca cheese, 8 oz, dairy. */
export interface ItemIdentity {
  productName: string;
  /** Its everyday name, 1 to 3 words ("Chicken thigh"). */
  shortName: string | null;
  /** Package size as sold ("8 oz", "1 gal"), or null for loose or weighed goods. */
  size: string | null;
  /** A rough guess at how much was bought, in whatever unit fits ("~20 small tortillas"). Gemini only. */
  guess?: string | null;
  /** Estimated total weight bought, in grams, for costing recipes. Gemini only. */
  grams?: number | null;
  category: ItemCategory | null;
  source: "gemini" | "openfoodfacts";
}

export interface ItemToIdentify {
  description: string;
  totalCents: number;
  quantityText: string | null;
}

const CATEGORIES = ["produce", "pantry", "junk_food", "household", "protein", "dairy", "beverage", "other"] as const;

export interface LookupResult {
  /** One per item, in order; null where it couldn't be identified. */
  found: Array<ItemIdentity | null>;
  /** Gemini is set up but didn't answer, so names, amounts and categories are poorer than usual. */
  unavailable: boolean;
}

/** The whole lookup, so that a scan, reading the photo included, fits in a serverless function's time limit. */
const LOOKUP_BUDGET_MS = 25_000;
const GEMINI_BUDGET_MS = 20_000;

/**
 * Look up what each receipt line is. Tries Gemini (one call for the whole receipt; Google Search too if GEMINI_SEARCH=on)
 * when GEMINI_API_KEY is set, then Open Food Facts for anything still unknown. Never throws: an item
 * that can't be identified comes back as null and keeps its keyword-based category.
 */
export async function identifyItems(items: ItemToIdentify[], store: string | null): Promise<LookupResult> {
  const deadline = Date.now() + LOOKUP_BUDGET_MS;
  let found: Array<ItemIdentity | null> = items.map(() => null);
  let unavailable = false;
  if (process.env.ITEM_LOOKUP === "off" || !items.length) return { found, unavailable };

  if (geminiConfigured()) {
    try {
      const reply = await askGemini(geminiPrompt(items, store, geminiSearchOn()), { budgetMs: GEMINI_BUDGET_MS });
      if (!geminiRows(reply).length) throw new Error("the reply was not a list of items");
      found = parseGeminiAnswer(reply, items.length);
    } catch (error) {
      unavailable = true;
      console.warn("Item lookup with Gemini failed:", error instanceof Error ? error.message : error);
    }
  }

  const missing = items.map((_, i) => i).filter((i) => !found[i]);
  await forEachLimited(missing, 3, async (i) => {
    const left = deadline - Date.now();
    if (left > 0) found[i] = await searchOpenFoodFacts(items[i].description, Math.min(left, 8_000)).catch(() => null);
  });
  return { found, unavailable };
}

// ---------- Gemini ----------

const geminiRow = z.object({
  i: z.number().int(),
  product: z.string().nullable(),
  short: z.string().nullable().optional(),
  size: z.string().nullable().optional(),
  guess: z.string().nullable().optional(),
  grams: z.number().nullable().optional(),
  category: z.string().nullable().optional()
});

/** The usable rows in the model's reply, ignoring any prose or code fences around them. */
function geminiRows(text: string) {
  return (jsonArrayIn(text) ?? []).flatMap((raw) => geminiRow.safeParse(raw).data ?? []);
}

function geminiPrompt(items: ItemToIdentify[], store: string | null, search: boolean): string {
  const lines = items.map(
    (item, i) =>
      `${i}. ${item.description} | $${(item.totalCents / 100).toFixed(2)}${item.quantityText ? ` | ${item.quantityText}` : ""}`
  );
  return `These lines are from a grocery receipt${store ? ` from ${store}` : ""}. Store receipts shorten and abbreviate product names and often start with a brand or store code.

For each line, work out what product was bought${search ? ". Search the web for brand names or abbreviations you don't recognize" : ""}; for example, "TALAVERA OAXACA" is an 8 oz ball of Talavera brand Oaxaca cheese.

Reply with only a JSON array, one object per line, in the same order:
[{"i": <line number>, "product": <full name of what it is with abbreviations spelled out, such as "Oaxaca cheese" or "Natural bone-in chicken thighs", or null if you can't tell>, "short": <its everyday name, see below>, "size": <package size as sold, such as "8 oz", "1 gal" or "12 ct", or null for loose or weighed goods or unless you are sure of the exact size>, "guess": <your best guess at how much was bought, judging by the product and its price at a San Francisco Bay Area grocery store, in whatever unit fits: a count, weight or volume; null for fees and deposits>, "grams": <your best estimate of the total weight bought in grams, as a number; null for fees, deposits and non-food>, "category": <one of ${CATEGORIES.join(", ")}>}]

"short" is what a person would call it out loud or on a shopping list, in 1 to 3 words: "Chicken thigh" for "Natural bone-in chicken thighs", "Root beer" for "A&W root beer", "Protein bar" for "Quest chocolate chip protein bar". It says what the thing is, not which kind: leave out the brand, cut, size, packaging, flavor, color, variety and words like organic or natural ("Onion" for yellow onions, "Apple" for Gala apples, "Mushrooms" for white mushrooms). Keep such a word only when the plain name would mean a different food ("Ground beef", "Green onion", "Sweet potato", "Almond milk"). Never name a product after its flavor or brand alone: chicken-flavored crackers are "Crackers", not "Chicken". Keep the brand only when people use it as the name, with the variant they would ask for: "Doritos", "Oreos", "Diet Coke", "Sprite Zero". Write it in sentence case. Use the singular for what is bought by the piece (Apple, Onion, Chicken thigh, Protein bar) and the plural for what comes as many in a pack (Eggs, Black beans, Corn tortillas, Blueberries).

For "guess", a rough answer is fine and expected: a $1.99 pack of corn tortillas could be "about 20 small tortillas" or "about 10 medium tortillas"; a $3.49 bunch of cilantro "1 bunch"; a $5.99 Oaxaca cheese "8 oz ball".

Use "other" for fees, deposits (CRV, bottle deposit) and ready-made meals. Use "junk_food" for chips, candy, cookies, snack bars and sweet snacks; sodas are "beverage".

Lines (text | price | weight if printed):
${lines.join("\n")}`;
}

/** What the model's reply says about each of `count` items. */
export function parseGeminiAnswer(text: string, count: number): Array<ItemIdentity | null> {
  const result: Array<ItemIdentity | null> = Array.from({ length: count }, () => null);
  for (const row of geminiRows(text)) {
    const product = row.product?.trim();
    if (row.i < 0 || row.i >= count || !product) continue;
    result[row.i] = {
      productName: product.slice(0, 200),
      shortName: shortNameFor(product, row.short),
      size: cleanSize(row.size),
      guess: cleanGuess(row.guess),
      grams: row.grams && row.grams > 0 && row.grams < 100_000 ? Math.round(row.grams) : null,
      category: asCategory(row.category),
      source: "gemini"
    };
  }
  return result;
}

// ---------- Open Food Facts ----------

/** Receipt words that say nothing about the product: store codes, units, "organic", section headers. */
const NOISE = new Set([
  "org", "organic", "each", "ea", "bunched", "loose", "sig", "bb", "the", "and", "with",
  "lb", "lbs", "oz", "gr", "ct", "pk", "pkg", "produce"
]);
const FILLER = new Set(["the", "and", "with", "for"]);

const offHit = z.object({
  product_name: z.string().optional(),
  brands: z.union([z.string(), z.array(z.string())]).optional(),
  quantity: z.string().optional(),
  categories_tags: z.array(z.string()).optional()
});

const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 2);
const stem = (w: string) => (w.length > 3 ? w.replace(/(?:es|s)$/, "") : w);

/**
 * Search Open Food Facts, accepting a product only when its name says no more and no less than the
 * receipt does (brand and words in parentheses aside). "FAIRLIFE MILK" must not become chocolate milk.
 */
export async function searchOpenFoodFacts(description: string, timeoutMs = 8_000): Promise<ItemIdentity | null> {
  const all = wordsOf(description);
  const receiptWords = all.filter((w) => !NOISE.has(w));
  if (!receiptWords.length) return null;
  // Receipts cut long names off at the column edge, so only the last word of a long line may be a prefix.
  const cutWord = description.trim().length >= 14 ? all[all.length - 1] : null;
  const matches = (receiptWord: string, word: string) =>
    stem(receiptWord) === stem(word) || (receiptWord === cutWord && receiptWord.length >= 3 && word.startsWith(receiptWord));

  const url = new URL("https://search.openfoodfacts.org/search");
  url.searchParams.set("q", receiptWords.join(" "));
  url.searchParams.set("page_size", "5");
  url.searchParams.set("fields", "product_name,brands,quantity,categories_tags");
  const response = await fetch(url, {
    headers: { "User-Agent": "receipt-scan/0.1 (self-hosted receipt tracker)" },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) return null;
  const hits = z.object({ hits: z.array(z.unknown()) }).parse(await response.json()).hits;

  for (const raw of hits) {
    const hit = offHit.safeParse(raw);
    if (!hit.success || !hit.data.product_name?.trim()) continue;
    // "Arborio rice, arborio" and "Friendly's, Barqs Root Beer": keep the most descriptive part.
    const name = hit.data.product_name
      .split(/,\s*/)
      .reduce((best, part) => (part.trim().length > best.length ? part.trim() : best), "");
    const nameWords = wordsOf(name);
    const brands = ([] as string[]).concat(hit.data.brands ?? []).map((b) => b.replace(/^[a-z]{2}:/, "").trim());
    const brandWords = brands.flatMap(wordsOf);

    // Every receipt word is in the product's name or brand...
    if (!receiptWords.every((r) => [...nameWords, ...brandWords].some((w) => matches(r, w)))) continue;
    // ...and the name adds nothing the receipt didn't say, except a description in parentheses.
    const core = wordsOf(name.replace(/\([^)]*\)/g, " ")).filter((w) => w.length >= 3 && !FILLER.has(w));
    if (!core.length || !core.every((w) => receiptWords.some((r) => matches(r, w)))) continue;

    // "CHEETOS CRUNCHY" finds "Crunchy" by Cheetos: show it as "Cheetos Crunchy".
    const brandOnly = receiptWords.some((r) => !nameWords.some((w) => matches(r, w)));
    const brand = brands.find((b) => wordsOf(b).some((w) => receiptWords.some((r) => matches(r, w))));
    const productName = brandOnly && brand ? `${brand[0].toUpperCase()}${brand.slice(1)} ${name}` : name;
    return {
      productName: productName.slice(0, 200),
      shortName: shortNameFor(productName),
      size: cleanSize(hit.data.quantity),
      category: categoryFromTags(hit.data.categories_tags ?? []),
      source: "openfoodfacts"
    };
  }
  return null;
}

const TAG_CATEGORIES: Array<[RegExp, ItemCategory]> = [
  [/sodas|soft-drinks|carbonated/, "beverage"],
  [/snacks|biscuits|cookies|candies|confectioner|chips|crisps|chocolates|crackers/, "junk_food"],
  [/cheeses|milks|yogurts|dairies|butters|creams/, "dairy"],
  [/beverages|drinks|juices|waters|coffees|teas|wines|beers/, "beverage"],
  [/meats|poultr|fishes|seafood|eggs|sausages|tofu/, "protein"],
  [/fresh-vegetables|fresh-fruits|fresh-herbs/, "produce"],
  [/cereals|pastas|rices|condiments|sauces|spices|oils|flours|sugars|canned|legumes|groceries|noodles/, "pantry"],
  [/cleaning|household|hygiene/, "household"]
];

function categoryFromTags(tags: string[]): ItemCategory | null {
  for (const [pattern, category] of TAG_CATEGORIES) {
    if (tags.some((tag) => pattern.test(tag))) return category;
  }
  return null;
}

// ---------- helpers ----------

function asCategory(value: string | null | undefined): ItemCategory | null {
  const v = value?.trim().toLowerCase();
  return (CATEGORIES as readonly string[]).includes(v ?? "") ? (v as ItemCategory) : null;
}

/** "about 20 small tortillas" -> "20 small tortillas"; the UI marks it as a guess. */
function cleanGuess(value: string | null | undefined): string | null {
  const v = value?.trim().replace(/^(?:~|about|approx(?:imately|\.)?|roughly|around)\s*/i, "");
  return v && v.length <= 60 ? v : null;
}

/** A package size with a unit ("8 oz", "24 x 355ml", "12 ct"); not "1 serving" or a bare "5". */
function cleanSize(value: string | null | undefined): string | null {
  const v = value?.trim();
  const unit = /\d\s*(?:fl\.?\s*oz|oz|lbs?|g|kg|ml|l|ct|count|pack|pk|gal|qt|pt)\b/i;
  return v && v.length <= 40 && unit.test(v) ? v : null;
}

const GRAMS_PER: Record<string, number> = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.3495, lb: 453.592, lbs: 453.592 };

/** Weight in grams from a size like "8 oz" or "500 g"; null for volumes and counts. */
export function sizeToGrams(size: string | null): number | null {
  const m = size?.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|grams?|g|oz|lbs?)\b(?!\s*fl)/);
  if (!m || /fl\.?\s*oz/.test(size!.toLowerCase())) return null;
  return Math.round(Number(m[1]) * GRAMS_PER[m[2]]);
}

async function forEachLimited<T>(values: T[], limit: number, fn: (value: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      while (next < values.length) await fn(values[next++]);
    })
  );
}
