import { listReviewedItems } from "@/lib/db/receipts";
import { trainCategoryModel, type ScannedItem } from "@/lib/learning/category-model";
import type { ExtractedItem, ExtractedReceipt } from "@/lib/receipts/extract";
import type { ItemCategory, NecessityLevel } from "@/lib/types";

/**
 * Adjust a new scan's categories to how this user has corrected earlier ones, and note what was guessed so that
 * this scan can be learned from too. The model is fitted afresh each time: that takes a fraction of a second,
 * and deleted receipts are forgotten at once. Never throws: without a model the categories stay as they were.
 */
export async function applyLearnedCategories(userId: string, receipt: ExtractedReceipt): Promise<ExtractedReceipt> {
  const scanned = receipt.items.map(asScanned);
  let categories = receipt.items.map((item) => item.category);
  try {
    if (scanned.length) {
      const model = trainCategoryModel(await listReviewedItems(userId));
      categories = scanned.map((item) => model.predict(item));
    }
  } catch (error) {
    console.warn("Learning from corrections failed:", error instanceof Error ? error.message : error);
  }
  return {
    ...receipt,
    items: receipt.items.map((item, i) => ({
      ...item,
      category: categories[i],
      necessity: necessityIn(categories[i], item),
      scanGuess: { ...scanned[i], shown: categories[i] }
    }))
  };
}

function asScanned(item: ExtractedItem): ScannedItem {
  return {
    text: item.description,
    productName: item.productName ?? null,
    shortName: item.shortName ?? null,
    lookup: item.lookupCategory ?? null,
    base: item.category
  };
}

/** Junk food is never necessary; anything moved out of it is no longer known to be unnecessary. */
function necessityIn(category: ItemCategory, item: ExtractedItem): NecessityLevel {
  if (category === item.category) return item.necessity;
  if (category === "junk_food") return "non_necessary";
  return item.necessity === "non_necessary" ? "unknown" : item.necessity;
}
