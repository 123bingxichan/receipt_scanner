import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { cookHistory, recordCook, undoLastCook } from "@/lib/db/pantry";
import { getRecipe } from "@/lib/db/recipes";
import { getCurrentUserId } from "@/lib/db/user";
import { productKey } from "@/lib/pantry/estimate";
import { cookInput } from "@/lib/pantry/validation";
import type { RecipeEstimate } from "@/lib/recipes/estimate";
import { firstIssue } from "@/lib/recipes/validation";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: "Recipe not found" }, { status: 404 });

/** How many times it was cooked, and when last. */
export const GET = withApiErrors(async (_request: NextRequest, { params }: Params) => {
  const userId = await getCurrentUserId();
  const { id } = await params;
  if (!(await getRecipe(userId, id))) return notFound();
  return NextResponse.json({ cooked: await cookHistory(userId, id) });
});

/**
 * "I made this": take out of the pantry every ingredient that was priced from one of your receipts, in the
 * amount the recipe uses. Ingredients priced from store estimates aren't in the pantry, so they're skipped.
 */
export const POST = withApiErrors(async (request: NextRequest, { params }: Params) => {
  const parsed = cookInput.safeParse((await request.json().catch(() => null)) ?? {});
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const userId = await getCurrentUserId();
  const { id } = await params;
  const recipe = await getRecipe(userId, id);
  if (!recipe) return notFound();

  const estimate = recipe.estimate as unknown as RecipeEstimate | null;
  const uses = (estimate?.ingredients ?? []).flatMap((x) =>
    x.source?.kind === "purchase" && x.grams && !x.line.optional
      ? [{ productKey: productKey(x.source.label), grams: x.grams }]
      : []
  );
  const used = await recordCook(userId, id, uses, parsed.data.usedAt);
  return NextResponse.json({ used, cooked: await cookHistory(userId, id) }, { status: 201 });
});

/** Undo the last "I made this". */
export const DELETE = withApiErrors(async (_request: NextRequest, { params }: Params) => {
  const userId = await getCurrentUserId();
  const { id } = await params;
  if (!(await getRecipe(userId, id))) return notFound();
  const removed = await undoLastCook(userId, id);
  return NextResponse.json({ removed, cooked: await cookHistory(userId, id) });
});
