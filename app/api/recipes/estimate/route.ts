import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { listPurchases } from "@/lib/db/recipes";
import { getCurrentUserId } from "@/lib/db/user";
import { estimateRecipe } from "@/lib/recipes/estimate";
import { estimateInput, firstIssue } from "@/lib/recipes/validation";

export const runtime = "nodejs";
export const maxDuration = 90;

/** Price an ingredient list without saving it. */
export const POST = withApiErrors(async (request: NextRequest) => {
  const parsed = estimateInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const userId = await getCurrentUserId();
  const estimate = await estimateRecipe(parsed.data.ingredientsText, await listPurchases(userId));
  return NextResponse.json({ estimate });
}, { limit: "estimate" });
