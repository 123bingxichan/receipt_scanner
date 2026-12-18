import { prisma } from "@/lib/db/client";
import type { PantryPurchase, PantryUseRecord } from "@/lib/pantry/estimate";
import type { ItemCategory } from "@/lib/types";

/** Everything on the user's saved receipts, for the pantry. */
export async function listPantryPurchases(userId: string): Promise<PantryPurchase[]> {
  const rows = await prisma.lineItem.findMany({
    where: { receipt: { userId, status: "APPROVED" } },
    select: {
      id: true,
      receiptId: true,
      description: true,
      productName: true,
      category: true,
      totalCents: true,
      quantityText: true,
      quantityGrams: true,
      createdAt: true,
      receipt: { select: { purchasedAt: true } }
    },
    orderBy: { createdAt: "desc" },
    take: 5000
  });
  return rows.map((r) => ({
    id: r.id,
    receiptId: r.receiptId,
    label: r.productName?.trim() || r.description,
    receiptText: r.description,
    category: r.category as ItemCategory,
    priceCents: r.totalCents ?? 0,
    grams: r.quantityGrams && r.quantityGrams > 0 ? r.quantityGrams : null,
    amountText: r.quantityText ?? "",
    boughtAt: (r.receipt.purchasedAt ?? r.createdAt).toISOString()
  }));
}

export async function listPantryUses(userId: string): Promise<PantryUseRecord[]> {
  const rows = await prisma.pantryUse.findMany({
    where: { userId },
    include: { recipe: { select: { name: true } } },
    orderBy: { usedAt: "desc" },
    take: 5000
  });
  return rows.map((r) => ({
    id: r.id,
    productKey: r.productKey,
    grams: r.grams,
    usedAt: r.usedAt.toISOString(),
    recipeName: r.recipe?.name ?? null
  }));
}

export function markUsedUp(userId: string, productKey: string, usedAt: Date) {
  return prisma.pantryUse.create({ data: { userId, productKey, grams: null, usedAt } });
}

/** Undo one use. Returns false when there was no such use. */
export async function deleteUse(userId: string, id: string): Promise<boolean> {
  return (await prisma.pantryUse.deleteMany({ where: { id, userId } })).count > 0;
}

/** Record cooking a recipe once: every ingredient that came out of the pantry, at one time. */
export async function recordCook(
  userId: string,
  recipeId: string,
  uses: Array<{ productKey: string; grams: number }>,
  usedAt: Date
): Promise<number> {
  if (!uses.length) return 0;
  return (
    await prisma.pantryUse.createMany({ data: uses.map((u) => ({ userId, recipeId, usedAt, ...u })) })
  ).count;
}

/** How many times a recipe was cooked (counting cookings that took something out of the pantry), and when last. */
export async function cookHistory(userId: string, recipeId: string): Promise<{ count: number; lastAt: string | null }> {
  const times = await prisma.pantryUse.groupBy({
    by: ["usedAt"],
    where: { userId, recipeId },
    orderBy: { usedAt: "desc" }
  });
  return { count: times.length, lastAt: times[0]?.usedAt.toISOString() ?? null };
}

/** Undo the most recent cooking of a recipe. Returns how many uses were removed. */
export async function undoLastCook(userId: string, recipeId: string): Promise<number> {
  const last = await prisma.pantryUse.findFirst({ where: { userId, recipeId }, orderBy: { usedAt: "desc" } });
  if (!last) return 0;
  return (await prisma.pantryUse.deleteMany({ where: { userId, recipeId, usedAt: last.usedAt } })).count;
}
