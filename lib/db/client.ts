import { PrismaClient } from "@prisma/client";
import { runtimeDatabaseUrl } from "@/lib/db/url.mjs";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const url = runtimeDatabaseUrl(process.env.DATABASE_URL, { serverless: Boolean(process.env.VERCEL) });
  return new PrismaClient(url ? { datasourceUrl: url } : undefined);
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
