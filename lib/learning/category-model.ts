import { matchCategory, words } from "@/lib/categorize";
import { Corrections, textKey } from "@/lib/learning/memory";
import { fit, scores, type Example } from "@/lib/learning/softmax";
import type { ItemCategory } from "@/lib/types";

const CLASSES: ItemCategory[] = ["produce", "pantry", "junk_food", "household", "protein", "dairy", "beverage", "other"];

/** What was known about an item when it was scanned. */
export interface ScannedItem {
  /** The receipt text as it was read. */
  text: string;
  productName: string | null;
  shortName: string | null;
  /** Gemini's category, when it gave one. */
  lookup: ItemCategory | null;
  /** The category from Gemini, the product database or the keyword rules: the answer without any learning. */
  base: ItemCategory;
}

/** An item the user has approved. */
export interface ReviewedItem {
  item: ScannedItem;
  /** The category it was saved with. */
  category: ItemCategory;
  /** Whether that differs from the category the user was shown. */
  corrected: boolean;
}

/** Chosen on the TUNING receipts in tests/learning; nearby values do about as well. */
export const SETTINGS = {
  /** How strongly to believe the starting answer: from Gemini, from a keyword rule, or from neither. */
  trustLookup: 2.5,
  trustRule: 2,
  trustNothing: 0.5,
  /** How much each kind of clue counts. */
  words: 1,
  name: 2,
  letters: 0.3,
  line: 0.5,
  source: 0.5,
  /** Leaving a category alone is weaker evidence than changing it. */
  correction: 4,
  confirmation: 0.5,
  /** Switches for the evaluation. */
  useMemory: true,
  useRegression: true
};
export type Settings = typeof SETTINGS;

/** The regression looks at this many of the latest different items, which keeps fitting under about a second. */
const MAX_EXAMPLES = 2000;

/** Undo misread digits inside words ("M1LK", "EGG5"), leaving sizes ("24CT") alone. */
function mendWords(text: string): string {
  return text.replace(/[A-Za-z0-9]+/g, (word) => {
    const digits = word.replace(/[^0-9]/g, "").length;
    if (!digits || digits * 2 >= word.length) return word;
    return word.replace(/[0158]/g, (d) => ({ "0": "o", "1": "l", "5": "s", "8": "b" })[d]!);
  });
}

/** Clues about an item, grouped; each group has length `strength` however many clues it holds. */
function clues(item: ScannedItem, s: Settings): Map<string, number> {
  const out = new Map<string, number>();
  const group = (strength: number, names: string[]) => {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    const length = Math.hypot(...counts.values());
    if (strength && length) for (const [name, n] of counts) out.set(name, (strength * n) / length);
  };
  const line = words(mendWords(item.text));
  const short = words(item.shortName ?? "");
  group(s.words, [...line, ...words(item.productName ?? ""), ...short].map((w) => `word:${w}`));
  // The last word says what a thing is: orange juice is a juice, not an orange.
  if (short.length) group(s.name, [`name:${short.join(" ")}`, `last:${short[short.length - 1]}`]);
  group(s.letters, line.flatMap((w) => letterTriples(w)).map((t) => `letters:${t}`));
  group(s.line, [`line:${textKey(item.text)}`]);
  group(s.source, [`base:${item.base}`]);
  return out;
}

function letterTriples(word: string): string[] {
  const padded = `_${word}_`;
  return Array.from({ length: Math.max(1, padded.length - 2) }, (_, i) => padded.slice(i, i + 3));
}

function priorFor(item: ScannedItem, s: Settings): number[] {
  const trust = item.lookup ? s.trustLookup : item.base !== "other" || matchCategory(item.text) ? s.trustRule : s.trustNothing;
  return CLASSES.map((c) => (c === item.base ? trust : 0));
}

export interface CategoryModel {
  predict(item: ScannedItem): ItemCategory;
}

/** Learn one user's categories from the items they approved, oldest first. */
export function trainCategoryModel(reviewed: ReviewedItem[], settings: Partial<Settings> = {}): CategoryModel {
  const s = { ...SETTINGS, ...settings };
  const corrections = new Corrections();
  const features = new Map<string, number>();
  const groups = new Map<string, { review: ReviewedItem; count: number }>();

  for (const review of reviewed) {
    if (review.corrected) corrections.add(review.item.text, { category: review.category, lookup: review.item.lookup });
    const { item, category, corrected } = review;
    const same = JSON.stringify([textKey(item.text), item.shortName, item.lookup, item.base, category, corrected]);
    const count = (groups.get(same)?.count ?? 0) + 1;
    groups.delete(same); // so that the latest are always last
    groups.set(same, { review, count });
  }

  const examples: Example[] = s.useRegression
    ? [...groups.values()].slice(-MAX_EXAMPLES).map(({ review, count }) => ({
        features: [...clues(review.item, s)].map(([name, value]): [number, number] => {
          if (!features.has(name)) features.set(name, features.size);
          return [features.get(name)!, value];
        }),
        prior: priorFor(review.item, s),
        label: CLASSES.indexOf(review.category),
        // A bottle deposit seen forty times shouldn't outweigh everything else.
        weight: (review.corrected ? s.correction : s.confirmation) * (1 + Math.log(count))
      }))
    : [];
  const weights = fit(examples, features.size, CLASSES.length);

  return {
    predict(item) {
      const known = s.useMemory ? corrections.find(item.text, item.lookup) : null;
      if (known) return known;
      const present = [...clues(item, s)].flatMap(([name, value]): Array<[number, number]> => {
        const f = features.get(name);
        return f === undefined ? [] : [[f, value]];
      });
      const score = scores(weights, present, priorFor(item, s));
      return CLASSES[score.indexOf(Math.max(...score))];
    }
  };
}
