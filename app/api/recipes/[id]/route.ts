import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { deleteRecipe, getRecipe, listPurchases, updateRecipe } from "@/lib/db/recipes";
import { getCurrentUserId } from "@/lib/db/user";
import { estimateRecipe } from "@/lib/recipes/estimate";
import { firstIssue, recipePatch, toRecipeRecord } from "@/lib/recipes/validation";

export const runtime = "nodejs";
export const maxDuration = 90;

type Params = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: "Recipe not found" }, { status: 404 });

export const GET = withApiErrors(async (_request: NextRequest, { params }: Params) => {
  const row = await getRecipe(await getCurrentUserId(), (await params).id);
  return row ? NextResponse.json({ recipe: toRecipeRecord(row) }) : notFound();
});

/** Edit a recipe. Changing the ingredients, or passing refresh: true, prices it again. */
export const PATCH = withApiErrors(async (request: NextRequest, { params }: Params) => {
  const parsed = recipePatch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const { id } = await params;
  const userId = await getCurrentUserId();
  const existing = await getRecipe(userId, id);
  if (!existing) return notFound();

  const { refresh, ...patch } = parsed.data;
  const text = patch.ingredientsText ?? existing.ingredientsText;
  const reprice = refresh || (patch.ingredientsText !== undefined && patch.ingredientsText !== existing.ingredientsText);
  const estimate = reprice ? await estimateRecipe(text, await listPurchases(userId)) : undefined;
  const row = await updateRecipe(userId, id, patch, estimate);
  return row ? NextResponse.json({ recipe: toRecipeRecord(row) }) : notFound();
}, { limit: "estimate" });

export const DELETE = withApiErrors(async (_request: NextRequest, { params }: Params) => {
  const deleted = await deleteRecipe(await getCurrentUserId(), (await params).id);
  return deleted ? new NextResponse(null, { status: 204 }) : notFound();
});
