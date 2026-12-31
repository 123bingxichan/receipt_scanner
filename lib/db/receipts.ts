import { Prisma } from "@prisma/client";
import { inferCategory } from "@/lib/categorize";
import { prisma } from "@/lib/db/client";
import type { ReviewedItem } from "@/lib/learning/category-model";
import { scanGuessSchema } from "@/lib/learning/guess";
import type { ExtractedReceipt } from "@/lib/receipts/extract";
import { dominantCategory } from "@/lib/receipts/mapper";
import { categorySchema, type ReceiptUpdate } from "@/lib/receipts/validation";
import { MAX_CENTS, MAX_GRAMS, upTo } from "@/lib/storable";

const withItems = { lineItems: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] } };

export function listReceipts(userId: string, status?: "APPROVED" | "NEEDS_REVIEW") {
  return prisma.receipt.findMany({
    where: { userId, ...(status ? { status } : {}) },
    include: withItems,
    orderBy: { createdAt: "desc" }
  });
}

export function getReceipt(userId: string, id: string) {
  return prisma.receipt.findFirst({ where: { id, userId }, include: withItems });
}

export function createReceipt(
  userId: string,
  input: {
    imageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    rawText: string;
    extracted: ExtractedReceipt;
  }
) {
  const { extracted } = input;
  return prisma.receipt.create({
    data: {
      userId,
      imageUrl: input.imageKey,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      rawText: input.rawText,
      status: "NEEDS_REVIEW",
      merchantName: extracted.merchantName,
      purchasedAt: extracted.purchasedAt,
      subtotalCents: upTo(MAX_CENTS, extracted.subtotalCents),
      taxCents: upTo(MAX_CENTS, extracted.taxCents),
      totalCents: upTo(MAX_CENTS, extracted.totalCents),
      lineItems: {
        create: extracted.items.map((i) => ({
          description: i.description,
          productName: i.productName ?? null,
          shortName: i.shortName ?? null,
          quantityText: i.quantityText,
          quantityGrams: upTo(MAX_GRAMS, i.quantityGrams),
          totalCents: upTo(MAX_CENTS, i.totalCents),
          category: i.category,
          necessity: i.necessity,
          scanGuess: i.scanGuess
        }))
      }
    },
    include: withItems
  });
}

/** Replace merchant/date/items on a receipt that is not yet approved. Returns null if not found. */
export async function updateReceipt(userId: string, id: string, update: ReceiptUpdate) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.receipt.findFirst({ where: { id, userId }, include: withItems });
    if (!existing) return null;
    if (existing.status === "APPROVED") throw new ReceiptLockedError();
    const originals = originalsOf(update.items, existing.lineItems);
    await tx.lineItem.deleteMany({ where: { receiptId: id } });
    return tx.receipt.update({
      where: { id },
      data: {
        merchantName: update.merchant,
        purchasedAt: new Date(update.purchasedAt),
        totalCents: update.items.reduce((s, i) => s + i.lineTotalCents, existing.taxCents ?? 0),
        lineItems: {
          create: update.items.map((i, n) => ({
            id: originals[n]?.id,
            description: i.name,
            productName: i.productName || null,
            shortName: i.shortName || null,
            quantityText: i.quantityText || null,
            quantityGrams: i.quantityGrams ?? null,
            totalCents: i.lineTotalCents,
            category: i.category,
            necessity: i.necessity,
            scanGuess: originals[n]?.scanGuess ?? undefined
          }))
        }
      },
      include: withItems
    });
  });
}

/**
 * The saved line item each updated item started as: the one with its id or, for a client that sends no ids, the
 * one with the same text. Only this receipt's items count, and each one only once.
 */
function originalsOf<T extends { id: string; description: string }>(items: ReceiptUpdate["items"], saved: T[]) {
  const left = new Set(saved);
  return items.map((item) => {
    const match = [...left].find((s) => (item.id ? s.id === item.id : s.description === item.name));
    if (match) left.delete(match);
    return match;
  });
}

/** What the user has approved, oldest first, to learn their categories from. */
export async function listReviewedItems(userId: string): Promise<ReviewedItem[]> {
  const rows = await prisma.lineItem.findMany({
    where: { receipt: { userId, status: "APPROVED" } },
    select: { description: true, productName: true, shortName: true, category: true, scanGuess: true },
    // Approving is the last change a receipt gets, so this is the order of approval.
    orderBy: [{ receipt: { updatedAt: "asc" } }, { id: "asc" }]
  });
  return rows.flatMap((row): ReviewedItem[] => {
    const category = categorySchema.safeParse(row.category).data;
    if (!category) return [];
    const guess = scanGuessSchema.safeParse(row.scanGuess).data;
    if (guess) return [{ item: guess, category, corrected: category !== guess.shown }];
    // Added by hand, or approved before guesses were kept. "Other" is also what an unset category looks like.
    if (category === "other") return [];
    const { description: text, productName, shortName } = row;
    return [{ item: { text, productName, shortName, lookup: null, base: inferCategory(text) }, category, corrected: false }];
  });
}

/** Mark approved and create exactly one Expense for it (idempotent). */
export async function approveReceipt(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const receipt = await tx.receipt.findFirst({ where: { id, userId }, include: withItems });
    if (!receipt) return null;
    if (receipt.status === "APPROVED") return receipt;

    const amountCents =
      receipt.totalCents ?? receipt.lineItems.reduce((s, i) => s + (i.totalCents ?? 0), 0);
    const categoryName = dominantCategory(
      receipt.lineItems.map((i) => ({ category: i.category, lineTotalCents: i.totalCents ?? 0 }))
    );
    const category = await tx.category.upsert({
      where: { name: categoryName },
      update: {},
      create: { name: categoryName }
    });
    await tx.expense.create({
      data: {
        userId,
        receiptId: id,
        categoryId: category.id,
        merchant: receipt.merchantName ?? "Unknown merchant",
        amountCents,
        currency: receipt.currency,
        spentAt: receipt.purchasedAt ?? receipt.createdAt
      }
    });
    return tx.receipt.update({ where: { id }, data: { status: "APPROVED" }, include: withItems });
  });
}

export async function deleteReceipt(userId: string, id: string): Promise<string | null> {
  const existing = await prisma.receipt.findFirst({ where: { id, userId } });
  if (!existing) return null;
  await prisma.receipt.delete({ where: { id } });
  return existing.imageUrl;
}

export class ReceiptLockedError extends Error {
  constructor() {
    super("Approved receipts cannot be edited.");
  }
}

export function isPrismaError(e: unknown): e is Prisma.PrismaClientKnownRequestError {
  return e instanceof Prisma.PrismaClientKnownRequestError;
}
