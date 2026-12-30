import { readFileSync } from "node:fs";
import type { Prisma } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

// Runs only when a real Postgres is available: RUN_DB_TESTS=1 npm test
const run = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

/**
 * Supabase serves the "public" schema to anyone with the project's public key, as the role "anon". These
 * check that such a visitor gets nothing, by making that role in a transaction that is then undone.
 */
run("Supabase's Data API", () => {
  const client = async () => (await import("@/lib/db/client")).prisma;
  afterAll(async () => (await client()).$disconnect());

  class Undo extends Error {}
  async function undone(work: (tx: Prisma.TransactionClient) => Promise<void>) {
    const prisma = await client();
    await prisma
      .$transaction(async (tx) => {
        await work(tx);
        throw new Undo();
      }, { timeout: 20_000 })
      .catch((error) => {
        if (!(error instanceof Undo)) throw error;
      });
  }
  const lockDown = readFileSync("prisma/lock-down.sql", "utf8");
  const openTables = (tx: Prisma.TransactionClient) =>
    tx.$queryRaw<Array<{ name: string }>>`
      SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity`;
  /** Tables, views and functions the role can use at all. */
  const reachable = (tx: Prisma.TransactionClient, role: string) =>
    tx.$queryRaw<Array<{ name: string }>>`
      SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
        AND has_table_privilege(${role}, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')`;

  it("has row level security on every table after the migrations", async () => {
    // If this fails, a migration added a table after the lock-down one. Vercel deploys fix that by running
    // prisma/lock-down.sql again; to fix it here too, end your migration with
    //   ALTER TABLE "YourTable" ENABLE ROW LEVEL SECURITY;
    expect((await openTables(await client())).map((t) => t.name)).toEqual([]);
  });

  it("gives the public roles nothing, even in a project that granted them everything", async () => {
    await undone(async (tx) => {
      for (const role of ["anon", "authenticated", "service_role"]) {
        await tx.$executeRawUnsafe(`CREATE ROLE ${role}`);
        await tx.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${role}`);
        await tx.$executeRawUnsafe(`GRANT ALL ON ALL TABLES IN SCHEMA public TO ${role}`);
        await tx.$executeRawUnsafe(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${role}`);
      }
      expect((await reachable(tx, "anon")).length).toBeGreaterThan(5);
      await tx.$executeRawUnsafe(`CREATE TABLE "AddedLater" (id int)`);
      await tx.$executeRawUnsafe(lockDown);
      await tx.$executeRawUnsafe(`CREATE TABLE "AddedAfterThat" (id int)`);
      for (const role of ["anon", "authenticated", "service_role"]) expect([role, await reachable(tx, role)]).toEqual([role, []]);
      expect(await openTables(tx)).toEqual([{ name: "AddedAfterThat" }]);
    });
  });

  it("shows no rows to a public role that somehow still has access", async () => {
    await undone(async (tx) => {
      await tx.user.create({ data: { email: `rls-${Date.now()}@example.com` } });
      expect(await tx.user.count()).toBeGreaterThan(0);
      await tx.$executeRawUnsafe("CREATE ROLE anon");
      await tx.$executeRawUnsafe("GRANT USAGE ON SCHEMA public TO anon");
      await tx.$executeRawUnsafe('GRANT ALL ON "User", "Receipt", "Session" TO anon');
      await tx.$executeRawUnsafe("SET LOCAL ROLE anon");
      const [{ count }] = await tx.$queryRaw<Array<{ count: bigint }>>`SELECT count(*) FROM "User"`;
      expect(Number(count)).toBe(0);
      await tx.$executeRawUnsafe("RESET ROLE");
    });
  });

  it("can be locked down twice, on a database without those roles", async () => {
    await undone(async (tx) => {
      await tx.$executeRawUnsafe(lockDown);
      await tx.$executeRawUnsafe(lockDown);
    });
  });
});
