import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";

/**
 * Tables left out of a person's download, and why. Every other table with a userId column is included
 * automatically; tests/security/data-ownership.test.ts fails for a table that is neither.
 */
export const NOT_EXPORTED: Record<string, string> = {
  User: "summarized under account",
  Session: "secrets that keep devices signed in",
  Account: "password hash and Google tokens",
  Verification: "short-lived sign-in secrets",
  RateLimit: "hashed counters, not tied to a person",
  LineItem: "included inside each receipt",
  Category: "the shared list of category names"
};

interface Finder {
  findMany(args: { where: { userId: string }; include?: Record<string, boolean> }): Promise<unknown[]>;
}

/** Tables that belong to one person, by their userId column. */
export function ownedModels(): string[] {
  return Prisma.dmmf.datamodel.models
    .filter((m) => !(m.name in NOT_EXPORTED) && m.fields.some((f) => f.name === "userId"))
    .map((m) => m.name);
}

/** Everything the app holds about a person, as JSON text in pieces: receipts with their items, recipes and so on. */
export async function* exportUserData(userId: string): AsyncGenerator<string> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, emailVerified: true, createdAt: true }
  });
  yield `{\n"exportedAt": ${JSON.stringify(new Date())},\n"account": ${JSON.stringify(user)}`;
  for (const model of ownedModels()) {
    const table = (prisma as unknown as Record<string, Finder>)[model[0].toLowerCase() + model.slice(1)];
    const rows = await table.findMany({ where: { userId }, ...(model === "Receipt" ? { include: { lineItems: true } } : {}) });
    yield `,\n${JSON.stringify(model)}: ${JSON.stringify(rows, null, 1)}`;
  }
  yield "\n}\n";
}
