import { z } from "zod";
import { text } from "@/lib/storable";

const ingredientsText = text()
  .trim()
  .min(1, "Add at least one ingredient")
  .max(20_000)
  .refine((t) => t.split(/\r?\n/).length <= 150, "Up to 150 ingredient lines");

export const recipeInput = z.object({
  name: text().trim().min(1, "Give the recipe a name").max(120),
  servings: z.number().int().min(1).max(1000),
  ingredientsText,
  // Shown as a link, so only web addresses: not javascript: or data:.
  sourceUrl: text().trim().url().regex(/^https?:\/\//i, "Use a link that starts with https://").max(500).nullable().optional()
});

export const recipePatch = recipeInput.partial().extend({
  /** Re-price the ingredients even if they didn't change. */
  refresh: z.boolean().optional()
});

export const estimateInput = z.object({ ingredientsText });

export interface RecipeRecord {
  id: string;
  name: string;
  servings: number;
  ingredientsText: string;
  sourceUrl: string | null;
  estimate: import("@/lib/recipes/estimate").RecipeEstimate | null;
  estimatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toRecipeRecord(row: {
  id: string;
  name: string;
  servings: number;
  ingredientsText: string;
  sourceUrl: string | null;
  estimate: unknown;
  estimatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): RecipeRecord {
  return {
    id: row.id,
    name: row.name,
    servings: row.servings,
    ingredientsText: row.ingredientsText,
    sourceUrl: row.sourceUrl,
    estimate: (row.estimate as RecipeRecord["estimate"]) ?? null,
    estimatedAt: row.estimatedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

/** First validation message, for a 400 response. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}
