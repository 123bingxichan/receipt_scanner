import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { markUsedUp } from "@/lib/db/pantry";
import { getCurrentUserId } from "@/lib/db/user";
import { productKey } from "@/lib/pantry/estimate";
import { usedUpInput } from "@/lib/pantry/validation";
import { firstIssue } from "@/lib/recipes/validation";

export const runtime = "nodejs";

/** Mark a pantry item used up. */
export const POST = withApiErrors(async (request: NextRequest) => {
  const parsed = usedUpInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const use = await markUsedUp(await getCurrentUserId(), productKey(parsed.data.productKey), parsed.data.usedAt);
  return NextResponse.json({ use: { id: use.id, usedAt: use.usedAt.toISOString() } }, { status: 201 });
});
