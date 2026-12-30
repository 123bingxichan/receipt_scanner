import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { extractReceipt, type ExtractedReceipt } from "@/lib/receipts/extract";
import type { ItemCategory } from "@/lib/types";

/** Hand-labelled real receipts. They never leave this computer, so without them these checks are skipped. */
export const PRIVATE_DIR = process.env.PRIVATE_RECEIPTS_DIR ?? path.join("tests", "fixtures", "receipts");
/** Where the lookup's saved answers for them go. */
export const PRIVATE_LOOKUPS_DIR = process.env.PRIVATE_LOOKUPS_DIR ?? PRIVATE_DIR;

/** The top half of a receipt that is also there in full (IMG_9739); counting both would score its items twice. */
const DUPLICATES = ["IMG_9737"];

export interface PrivateReceipt {
  name: string;
  receipt: ExtractedReceipt;
  /** One per item, by position; null where the label was left out because nobody could tell. */
  labels: Array<ItemCategory | null>;
}

/** The labelled receipts in the order they were photographed, as the app reads them from their recorded OCR text. */
export function privateReceipts(): PrivateReceipt[] {
  if (!existsSync(PRIVATE_DIR)) return [];
  return readdirSync(PRIVATE_DIR)
    .filter((file) => /^IMG_.*\.expected\.json$/.test(file))
    .sort()
    .map((file) => file.replace(".expected.json", ""))
    .filter((name) => !DUPLICATES.includes(name))
    .flatMap((name) => {
      const expected = JSON.parse(readFileSync(path.join(PRIVATE_DIR, `${name}.expected.json`), "utf8"));
      if (!expected.items?.length) return [];
      const receipt = extractReceipt(readFileSync(path.join(PRIVATE_DIR, `${name}.ocr.txt`), "utf8"));
      const items: Array<{ totalCents: number; category?: ItemCategory }> = expected.items;
      if (items.length !== receipt.items.length || items.some((item, i) => item.totalCents !== receipt.items[i].totalCents)) {
        console.warn(`${name} is left out: its labels don't line up with the items read from it`);
        return [];
      }
      return [{ name, receipt, labels: items.map((item) => item.category ?? null) }];
    });
}
