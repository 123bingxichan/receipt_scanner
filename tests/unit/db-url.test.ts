import { describe, expect, it } from "vitest";
import { databaseUrlProblem, migrationDatabaseUrl, runtimeDatabaseUrl, supabaseUrlFrom } from "@/lib/db/url.mjs";

const pooler = "postgresql://postgres.abcdefghijklmnop:secret1@aws-0-us-west-1.pooler.supabase.com:6543/postgres";
const session = pooler.replace(":6543", ":5432");
const direct = "postgresql://postgres:secret1@db.abcdefghijklmnop.supabase.co:5432/postgres";
const laptop = "postgresql://me:pw@localhost:5432/receipt_scan";

describe("database addresses", () => {
  it("connects the app through the transaction pooler, whichever pooler address was pasted", () => {
    for (const pasted of [pooler, session]) {
      const url = new URL(runtimeDatabaseUrl(pasted, { serverless: true })!);
      expect(url.port).toBe("6543");
      expect(Object.fromEntries(url.searchParams)).toEqual({ sslmode: "require", pgbouncer: "true", connection_limit: "5" });
    }
  });

  it("runs migrations through the session pooler, which supports them", () => {
    const url = new URL(migrationDatabaseUrl(`${pooler}?pgbouncer=true&connection_limit=1`)!);
    expect(url.port).toBe("5432");
    expect(Object.fromEntries(url.searchParams)).toEqual({ sslmode: "require" });
    expect(migrationDatabaseUrl(pooler, direct)).toBe(direct);
  });

  it("leaves other databases alone", () => {
    expect(runtimeDatabaseUrl(laptop, { serverless: true })).toBe(laptop);
    expect(migrationDatabaseUrl(laptop)).toBe(laptop);
    expect(runtimeDatabaseUrl(undefined)).toBeUndefined();
  });

  it("finds the project's web address", () => {
    expect(supabaseUrlFrom(pooler)).toBe("https://abcdefghijklmnop.supabase.co");
    expect(supabaseUrlFrom(direct)).toBe("https://abcdefghijklmnop.supabase.co");
    expect(supabaseUrlFrom(laptop)).toBeNull();
  });

  it("explains common mistakes", () => {
    const problem = (url: string | undefined) => databaseUrlProblem(url, { serverless: true });
    expect(problem(pooler)).toBeNull();
    expect(problem(undefined)).toMatch(/missing/);
    expect(problem(pooler.replace("secret1", "[YOUR-PASSWORD]"))).toMatch(/placeholder/);
    expect(problem(pooler.replace("secret1", "[secret1]"))).toMatch(/brackets/);
    expect(problem(pooler.replace("secret1", "a#b/c"))).toMatch(/letters and numbers/);
    expect(problem(direct)).toMatch(/Transaction pooler/);
    expect(problem(laptop)).toMatch(/computer's own/);
    expect(databaseUrlProblem(laptop)).toBeNull();
  });
});
