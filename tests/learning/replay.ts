import { inferCategory } from "@/lib/categorize";
import { trainCategoryModel, type ReviewedItem, type ScannedItem, type Settings } from "@/lib/learning/category-model";
import { textKey } from "@/lib/learning/memory";
import type { ItemCategory } from "@/lib/types";

export interface LabelledItem {
  item: ScannedItem;
  /** Null when there is no label: it is neither scored nor learned from. */
  label: ItemCategory | null;
}

export interface Lookup {
  productName: string;
  shortName: string | null;
  category: ItemCategory | null;
}

/** An item as the app would know it at scan time, given the lookup's saved answer. */
export function scanned(text: string, found: Lookup | null): ScannedItem {
  return {
    text,
    productName: found?.productName ?? null,
    shortName: found?.shortName ?? null,
    lookup: found?.category ?? null,
    base: found?.category ?? inferCategory(text)
  };
}

export interface Result {
  items: number;
  /** Items whose category the user would have to change. */
  corrections: number;
  perReceipt: number[];
  /** The same, only for texts that no earlier receipt had: nothing can be remembered, it has to generalize. */
  newItems: number;
  newCorrections: number;
  /** Items the lookup had wrong and learning fixed, and the other way around. */
  helped: number;
  harmed: number;
}

/** Go through the receipts in order: predict one whole receipt, then reveal its labels and learn from them. */
export function replay(receipts: LabelledItem[][], settings: Partial<Settings>): Result {
  const reviewed: ReviewedItem[] = [];
  const seen = new Set<string>();
  const result: Result = { items: 0, corrections: 0, perReceipt: [], newItems: 0, newCorrections: 0, helped: 0, harmed: 0 };
  for (const receipt of receipts) {
    const model = trainCategoryModel(reviewed, settings);
    const scored = receipt.flatMap(({ item, label }) => (label ? [{ item, label, shown: model.predict(item) }] : []));
    result.perReceipt.push(scored.filter((r) => r.shown !== r.label).length);
    for (const { item, label, shown } of scored) {
      const wrong = shown !== label;
      result.items++;
      if (wrong) result.corrections++;
      if (!wrong && item.base !== label) result.helped++;
      if (wrong && item.base === label) result.harmed++;
      if (!seen.has(textKey(item.text))) {
        result.newItems++;
        if (wrong) result.newCorrections++;
      }
    }
    for (const { item, label, shown } of scored) {
      reviewed.push({ item, category: label, corrected: shown !== label });
      seen.add(textKey(item.text));
    }
  }
  return result;
}

/** Today's behaviour: the starting answer, every time. */
export const BASELINE: Partial<Settings> = { useMemory: false, useRegression: false };
