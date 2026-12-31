import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { deleteUse } from "@/lib/db/pantry";
import { getCurrentUserId } from "@/lib/db/user";

export const runtime = "nodejs";

/** Undo a use: a used-up mark, or one ingredient of a cooking. */
export const DELETE = withApiErrors(async (_request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const removed = await deleteUse(await getCurrentUserId(), (await params).id);
  return removed ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Not found" }, { status: 404 });
});
