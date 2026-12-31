import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { passwordLinksOf } from "@/lib/auth/email";

/** For the owner's command line tool (scripts/account.ts). Nothing on the website calls these. */

export async function listAccounts(prisma: PrismaClient) {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    include: { accounts: { select: { providerId: true } }, _count: { select: { receipts: true, sessions: true } } }
  });
  return users.map((u) => ({
    email: u.email,
    signsInWith: u.accounts.map((a) => (a.providerId === "credential" ? "password" : a.providerId)).join(", ") || "nothing yet",
    receipts: u._count.receipts,
    signedInDevices: u._count.sessions,
    created: u.createdAt.toISOString().slice(0, 10)
  }));
}

/** Set a password, sign every device out and end any links for choosing one. False when there is no such account. */
export async function setPassword(prisma: PrismaClient, email: string, password: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) return false;
  const hash = await hashPassword(password);
  await prisma.$transaction([
    prisma.account.upsert({
      where: { providerId_accountId: { providerId: "credential", accountId: user.id } },
      update: { password: hash },
      create: { id: randomUUID(), providerId: "credential", accountId: user.id, userId: user.id, password: hash }
    }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.verification.deleteMany({ where: passwordLinksOf(user.id) })
  ]);
  return true;
}

/** Give an account another address, for example to turn the laptop's local user into a real account. */
export async function renameAccount(prisma: PrismaClient, from: string, to: string): Promise<string | null> {
  if (!to.includes("@")) return "The new address isn't an email address.";
  if (await prisma.user.findUnique({ where: { email: to }, select: { id: true } })) return "An account already has the new address.";
  const { count } = await prisma.user.updateMany({ where: { email: from }, data: { email: to, emailVerified: false } });
  if (!count) return "No account has the old address.";
  await prisma.session.deleteMany({ where: { user: { email: to } } });
  return null;
}
