import { Prisma, type PrismaClient } from "@prisma/client";
import { NOT_EXPORTED } from "@/lib/db/export";

type Row = Record<string, unknown>;
interface Table {
  findMany(args: { where: Row; select?: Row }): Promise<Row[]>;
  createMany(args: { data: Row[]; skipDuplicates: boolean }): Promise<{ count: number }>;
}

const table = (db: unknown, model: string) => (db as Record<string, Table>)[model[0].toLowerCase() + model.slice(1)];
const models = Prisma.dmmf.datamodel.models;

/** The foreign keys of a table: which field points at which other table. */
const links = (model: string) =>
  models
    .find((m) => m.name === model)!
    .fields.filter((f) => f.relationFromFields?.length === 1 && f.type !== "User")
    .map((f) => ({ relation: f.name, field: f.relationFromFields![0], to: f.type, required: f.isRequired }));

/**
 * Every table that holds one person's data, each after the ones it points at. Read from the schema, so
 * tables added later are copied too. LineItem has no userId and belongs to a person through its receipt.
 */
function personalModels(): Array<{ name: string; owner: string | null }> {
  const skip = new Set(Object.keys(NOT_EXPORTED).filter((name) => name !== "LineItem"));
  const found: Array<{ name: string; owner: string | null }> = [];
  const visit = (name: string) => {
    if (skip.has(name) || found.some((f) => f.name === name)) return;
    for (const link of links(name)) if (link.to !== name) visit(link.to);
    const owned = models.find((m) => m.name === name)!.fields.some((f) => f.name === "userId");
    found.push({ name, owner: owned ? null : (links(name).find((l) => l.required)?.relation ?? null) });
  };
  models.forEach((m) => visit(m.name));
  return found;
}

/**
 * Copy one person's receipts, photos, recipes and everything else into an account in another database.
 * Only adds: rows already there are skipped, so running it twice is harmless, and the original is untouched.
 */
export async function copyPerson({ from, to, fromUserId, toUserId, copyPhoto }: {
  from: PrismaClient;
  to: PrismaClient;
  fromUserId: string;
  toUserId: string;
  /** Copies a stored photo and returns the receipt fields that describe the copy. */
  copyPhoto: (key: string) => Promise<{ imageUrl: string; mimeType?: string; sizeBytes?: number }>;
}): Promise<Record<string, number>> {
  const copied: Record<string, number> = {};

  // Categories are shared by everyone and matched by name.
  const categoryIds = new Map<string, string>();
  for (const { id, name, color } of await from.category.findMany({ where: { expenses: { some: { userId: fromUserId } } } })) {
    categoryIds.set(id, (await to.category.upsert({ where: { name }, update: {}, create: { name, color } })).id);
  }

  for (const { name, owner } of personalModels()) {
    const rows = await table(from, name).findMany({ where: owner ? { [owner]: { userId: fromUserId } } : { userId: fromUserId } });
    const there = new Set((await table(to, name).findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true } })).map((r) => r.id));
    copied[name] = 0;
    for (const row of rows) {
      if (there.has(row.id)) continue;
      const data: Row = { ...row };
      if (!owner) data.userId = toUserId;
      if (typeof data.categoryId === "string" && links(name).some((l) => l.to === "Category")) data.categoryId = categoryIds.get(data.categoryId) ?? null;
      if (name === "Receipt") Object.assign(data, await copyPhoto(String(row.imageUrl)));
      // An empty JSON column reads as null but can't be written as one.
      for (const [field, value] of Object.entries(data)) if (value === null) delete data[field];
      copied[name] += (await table(to, name).createMany({ data: [data], skipDuplicates: true })).count;
    }
  }
  return copied;
}
