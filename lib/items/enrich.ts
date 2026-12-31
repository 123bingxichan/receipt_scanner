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
      // Anything the receipt doesn't say is marked with "~" as an estimate: a looked-up package size (the same
      // salami came back as 4 oz, then 3.5 oz) or, without one, Gemini's rough guess ("~20 small tortillas").
      const lookedUp = item.quantityText ? null : (size ?? found.guess);
      const amount = lookedUp && !isPrinted(lookedUp, item.description) ? `~${lookedUp}` : lookedUp;
      return {
        ...item,
        productName: found.productName,
        shortName: found.shortName,
        quantityText: amount ?? item.quantityText,
        quantityGrams: item.quantityGrams ?? (size ? sizeToGrams(size) : null) ?? found.grams ?? null,
        category,
        lookupCategory: found.source === "gemini" ? found.category : null,
        necessity: category === item.category ? item.necessity : inferNecessity(found.productName)
      };
    })
  };
}

/** Whether the receipt line gives this amount itself: "8 oz" for "CHOBANI 8OZ", but not for "TALAVERA OAXACA". */
function isPrinted(amount: string, line: string): boolean {
  const [, number, unit] = amount.match(/(\d+(?:\.\d+)?)\s*([a-z])/i) ?? [];
  if (!number) return false;
  return new RegExp(`(?<![\\d.])${number.replace(".", "\\.")}[\\s-]*${unit}`, "i").test(line);
}
