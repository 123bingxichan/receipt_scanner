/** Find the things you bought that could be a recipe ingredient. */

export interface Purchase {
  id: string;
  /** Text printed on the receipt. */
  name: string;
  /** What it really is, from the item lookup. */
  productName: string | null;
  priceCents: number;
  /** Total weight bought, printed or estimated; null when unknown. */
  grams: number | null;
  purchasedAt: string;
}

/** Words that don't change what an ingredient is. */
const IGNORE = new Set([
  "all", "purpose", "unbleached", "bleached", "pure", "plain", "large", "small", "medium", "extra", "jumbo",
  "fresh", "organic", "org", "packed", "firmly", "lightly", "softened", "melted", "chopped", "minced",
  "diced", "sliced", "cold", "warm", "room", "temperature", "cut", "into", "piece", "the", "of", "and",
  "a", "an", "or", "sig", "bb", "cage", "natural", "bunched", "loose", "each", "ea", "brand", "premium"
]);
/** Extra words on a purchase that don't make it a different ingredient: "fine sea salt" is still salt. */
const HARMLESS = new Set([
  "fine", "sea", "free", "range", "pasture", "raised", "grade", "aa", "white", "salted", "unsalted", "virgin", "yellow",
  "boneless", "skinless"
]);
const SYNONYMS: Record<string, string> = { granulated: "white", caster: "white", confectioner: "powdered", icing: "powdered" };

function singular(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (/(?:ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function ingredientTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\b(?:light|dark) brown\b/g, "brown")
    .split(/[^a-z]+/)
    .map(singular)
    .map((w) => SYNONYMS[w] ?? w)
    .filter((w) => w.length >= 2 && !IGNORE.has(w));
}

export interface Candidate {
  purchase: Purchase;
  score: number;
  /**
   * Same ingredient by the words alone, so it can be priced without asking Gemini. Every word of the ingredient
   * is in the purchase, and the purchase adds only harmless words ("fine sea salt" for "salt"), or, for an
   * ingredient of two or more words, ends in the same word ("beef chuck roast" for "chuck roast").
   * "corn flour" isn't sure for "flour", nor "peanut butter cups" for "peanut butter".
   */
  sure: boolean;
}

/**
 * Purchases whose name contains the ingredient's main word ("sugar" in "light brown sugar"), best first.
 * More of the ingredient's words in common ranks higher; extra words and older purchases rank lower.
 */
export function candidatePurchases(ingredient: string, purchases: Purchase[], limit = 4): Candidate[] {
  const wanted = ingredientTokens(ingredient);
  const head = wanted[wanted.length - 1];
  if (!head) return [];
  const newest = Math.max(0, ...purchases.map((p) => Date.parse(p.purchasedAt) || 0));
  const scored: Candidate[] = [];
  for (const purchase of purchases) {
    const ageDays = (newest - (Date.parse(purchase.purchasedAt) || 0)) / 86_400_000;
    let best: Candidate | null = null;
    // Judge both what it is ("Beef chuck roast") and the receipt text ("BB CHUCK ROAST"); keep the better.
    for (const label of [purchase.productName, purchase.name]) {
      const tokens = label ? ingredientTokens(label) : [];
      const have = new Set(tokens);
      if (!have.has(head)) continue;
      const common = wanted.filter((w) => have.has(w)).length;
      const extraWords = [...have].filter((w) => !wanted.includes(w));
      const sure =
        common === wanted.length &&
        (extraWords.every((w) => HARMLESS.has(w)) || (wanted.length >= 2 && tokens[tokens.length - 1] === head));
      const score = common / wanted.length - 0.05 * extraWords.length - Math.min(ageDays, 365) / 3650;
      if (!best || (sure && !best.sure) || (sure === best.sure && score > best.score)) best = { purchase, sure, score };
    }
    if (best) scored.push(best);
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
