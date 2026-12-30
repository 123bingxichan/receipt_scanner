import { inferCategory, inferNecessity } from "@/lib/categorize";
import { identifyItems, sizeToGrams } from "@/lib/items/lookup";
import type { ExtractedReceipt } from "@/lib/receipts/extract";

/** Add what each item really is, its everyday name, its package size and a better category, where the lookup finds them. */
export async function enrichReceipt(receipt: ExtractedReceipt): Promise<ExtractedReceipt> {
  const { found: identities, unavailable } = await identifyItems(
    receipt.items.map((i) => ({ description: i.description, totalCents: i.totalCents, quantityText: i.quantityText })),
    receipt.merchantName
  );
  return {
    ...receipt,
    lookupUnavailable: unavailable,
    items: receipt.items.map((item, n) => {
      const found = identities[n];
      if (!found) return item;
      // Gemini saw the whole receipt and searched the web, so its category wins. A database match only
      // fills in items the keyword rules couldn't place.
      const category =
        found.source === "gemini"
          ? (found.category ?? item.category)
          : item.category === "other"
            ? (found.category ?? inferCategory(found.productName))
            : item.category;
      // A weight printed on the receipt (0.22 lb of garlic) is what was bought. A database's package size
      // means nothing for loose produce.
      const size =
        item.quantityText || (found.source === "openfoodfacts" && category === "produce") ? null : found.size;
      // Otherwise show Gemini's rough guess ("~20 small tortillas"), marked with "~" as an estimate.
      const guess = !item.quantityText && !size && found.guess ? `~${found.guess}` : null;
      return {
        ...item,
        productName: found.productName,
        shortName: found.shortName,
        quantityText: size ?? guess ?? item.quantityText,
        quantityGrams: item.quantityGrams ?? (size ? sizeToGrams(size) : null) ?? found.grams ?? null,
        category,
        lookupCategory: found.source === "gemini" ? found.category : null,
        necessity: category === item.category ? item.necessity : inferNecessity(found.productName)
      };
    })
  };
}
