import { z } from "zod";
import { MAX_CENTS, MAX_GRAMS, MAX_TOTAL_CENTS, text } from "@/lib/storable";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;

export function validateUpload(file: { type: string; size: number }): string | null {
  if (file.size === 0) return "File is empty.";
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
    return "Unsupported file type. Use JPEG, PNG, WebP or HEIC.";
  }
  if (file.size > MAX_UPLOAD_BYTES) return "File is too large (max 10 MB).";
  return null;
}

export const categorySchema = z.enum([
  "produce",
  "pantry",
  "junk_food",
  "household",
  "protein",
  "dairy",
  "beverage",
  "other"
]);
const necessity = z.enum(["necessary", "non_necessary", "unknown"]);

export const itemSchema = z.object({
  /** The item's id as last returned; left out or unknown for an item added by hand. */
  id: text().max(64).optional(),
  name: text().trim().min(1).max(300),
  productName: text().trim().max(200).optional(),
  shortName: text().trim().max(80).optional(),
  quantityText: text().max(100).default(""),
  quantityGrams: z.number().int().nonnegative().max(MAX_GRAMS).optional(),
  lineTotalCents: z.number().int().min(0).max(MAX_CENTS),
  category: categorySchema,
  necessity
});

export const receiptUpdateSchema = z.object({
  merchant: text().trim().min(1).max(200),
  // The database has no year 0.
  purchasedAt: z.string().datetime().refine((t) => !t.startsWith("0000"), "Check the date"),
  items: z
    .array(itemSchema)
    .max(500)
    .refine((items) => items.reduce((sum, i) => sum + i.lineTotalCents, 0) <= MAX_TOTAL_CENTS, "These items add up to too much")
});

export type ReceiptUpdate = z.infer<typeof receiptUpdateSchema>;
