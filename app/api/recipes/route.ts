import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { createRecipe, listPurchases, listRecipes } from "@/lib/db/recipes";
import { getCurrentUserId } from "@/lib/db/user";
import { estimateRecipe } from "@/lib/recipes/estimate";
import { firstIssue, recipeInput, toRecipeRecord } from "@/lib/recipes/validation";

export const runtime = "nodejs";
export const maxDuration = 90;

export const GET = withApiErrors(async () => {
  const userId = await getCurrentUserId();
  return NextResponse.json({ recipes: (await listRecipes(userId)).map(toRecipeRecord) });
});

/** Save a recipe and price it. */
export const POST = withApiErrors(async (request: NextRequest) => {
  const parsed = recipeInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const userId = await getCurrentUserId();
  const estimate = await estimateRecipe(parsed.data.ingredientsText, await listPurchases(userId));
  const row = await createRecipe(userId, parsed.data, estimate);
  return NextResponse.json({ recipe: toRecipeRecord(row) }, { status: 201 });
}, { limit: "estimate" });
