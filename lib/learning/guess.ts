import { z } from "zod";
import { categorySchema } from "@/lib/receipts/validation";

/** What a scan knew about an item, saved with it: the model's inputs and the category the user was shown. */
export const scanGuessSchema = z.object({
  text: z.string(),
  productName: z.string().nullable(),
  shortName: z.string().nullable(),
  lookup: categorySchema.nullable(),
  base: categorySchema,
  shown: categorySchema
});

export type ScanGuess = z.infer<typeof scanGuessSchema>;
