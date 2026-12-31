import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { Purchase } from "@/lib/recipes/match";
import type { RecipeEstimate } from "@/lib/recipes/estimate";

/** Every priced line item on the user's saved receipts, newest first, for costing recipes. */
export async function listPurchases(userId: string): Promise<Purchase[]> {
  const rows = await prisma.lineItem.findMany({
    where: { receipt: { userId, status: "APPROVED" }, totalCents: { gt: 0 } },
    select: {
      id: true,
      description: true,
      productName: true,
      totalCents: true,
      quantityGrams: true,
      createdAt: true,
      receipt: { select: { purchasedAt: true } }
    },
    orderBy: { createdAt: "desc" },
    take: 2000
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.description,
    productName: r.productName,
    priceCents: r.totalCents ?? 0,
    grams: r.quantityGrams && r.quantityGrams > 0 ? r.quantityGrams : null,
    purchasedAt: (r.receipt.purchasedAt ?? r.createdAt).toISOString()
  }));
}

export function listRecipes(userId: string) {
  return prisma.recipe.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } });
}

export function getRecipe(userId: string, id: string) {
  return prisma.recipe.findFirst({ where: { id, userId } });
}

export function createRecipe(
  userId: string,
  input: { name: string; servings: number; ingredientsText: string; sourceUrl?: string | null },
  estimate: RecipeEstimate
) {
  return prisma.recipe.create({
    data: {
      userId,
      ...input,
      sourceUrl: input.sourceUrl ?? null,
      estimate: estimate as unknown as Prisma.InputJsonValue,
      estimatedAt: new Date(estimate.estimatedAt)
    }
  });
}

/** Update a recipe; pass a new estimate when the ingredients changed or prices were refreshed. */
export async function updateRecipe(
  userId: string,
  id: string,
  patch: { name?: string; servings?: number; ingredientsText?: string; sourceUrl?: string | null },
  estimate?: RecipeEstimate
) {
  const { count } = await prisma.recipe.updateMany({
    where: { id, userId },
    data: {
      ...patch,
      ...(estimate
        ? { estimate: estimate as unknown as Prisma.InputJsonValue, estimatedAt: new Date(estimate.estimatedAt) }
        : {})
    }
  });
  return count ? getRecipe(userId, id) : null;
}

export async function deleteRecipe(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.recipe.deleteMany({ where: { id, userId } });
  return count > 0;
}
