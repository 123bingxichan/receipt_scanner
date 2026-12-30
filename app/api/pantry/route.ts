import { NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { listPantryPurchases, listPantryUses } from "@/lib/db/pantry";
import { getCurrentUserId } from "@/lib/db/user";

export const runtime = "nodejs";

/**
 * What's been bought and used. The browser works out what's left (lib/pantry/estimate.ts buildPantry), since
 * that depends on its own clock and time zone.
 */
export const GET = withApiErrors(async () => {
  const userId = await getCurrentUserId();
  const [purchases, uses] = await Promise.all([listPantryPurchases(userId), listPantryUses(userId)]);
  return NextResponse.json({ purchases, uses });
});
