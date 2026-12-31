import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomEmail, randomPassword } from "../helpers/people";

// Runs only when a real Postgres is available: RUN_DB_TESTS=1 npm test
const run = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

run("the owner's command line tools", () => {
  let here: PrismaClient;
  /** A second, empty copy of the tables, standing in for the live app's database. */
  let there: PrismaClient;
  const schema = `copy_test_${randomBytes(5).toString("hex")}`;
  const users: string[] = [];

  beforeAll(async () => {
    here = (await import("@/lib/db/client")).prisma;
    await here.$connect();
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set("schema", schema);
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      stdio: "pipe"
    });
    there = new PrismaClient({ datasourceUrl: url.toString() });
  }, 60_000);

  afterAll(async () => {
    await there?.$disconnect();
    await here.user.deleteMany({ where: { id: { in: users } } });
    await here.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await here.$disconnect();
  });

  async function person() {
    const user = await here.user.create({ data: { email: randomEmail("owner") } });
    users.push(user.id);
    return user;
  }

  it("copies one person's data to another database, once, and leaves the original", async () => {
    const { copyPerson } = await import("@/lib/db/copy");
    const [owner, stranger] = [await person(), await person()];
    // What the scan guessed, which the app learns from once it's corrected (lib/learning).
    const scanGuess = { text: "RICE", productName: null, shortName: null, lookup: null, base: "produce", shown: "produce" };
    await here.receipt.create({ data: { userId: stranger.id, imageUrl: "stranger/x.jpg" } });
    const receipt = await here.receipt.create({
      data: {
        userId: owner.id,
        imageUrl: `${owner.id}/a.png`,
        mimeType: "image/png",
        merchantName: "Shop",
        lineItems: { create: [{ description: "MILK", totalCents: 469 }, { description: "RICE", totalCents: 1099, category: "pantry", scanGuess }] }
      }
    });
    const { id: categoryId } = await here.category.upsert({ where: { name: "pantry" }, update: {}, create: { name: "pantry" } });
    await here.expense.create({
      data: { userId: owner.id, receiptId: receipt.id, categoryId, merchant: "Shop", amountCents: 1568, spentAt: new Date("2026-10-03T12:00:00Z") }
    });
    const recipe = await here.recipe.create({ data: { userId: owner.id, name: "Rice", ingredientsText: "rice", estimate: { total: 1 } } });
    await here.recipe.create({ data: { userId: owner.id, name: "No estimate", ingredientsText: "rice" } });
    await here.pantryUse.create({ data: { userId: owner.id, productKey: "rice", grams: 100, recipeId: recipe.id, usedAt: new Date() } });

    const account = await there.user.create({ data: { email: "me@example.com" } });
    // The live app already has this category, under another id.
    const category = await there.category.create({ data: { name: "pantry" } });
    const copy = () =>
      copyPerson({
        from: here, to: there, fromUserId: owner.id, toUserId: account.id,
        copyPhoto: async (key) => ({ imageUrl: `${account.id}/${key.split("/")[1].replace("png", "jpg")}`, mimeType: "image/jpeg" })
      });
    expect(await copy()).toMatchObject({ Receipt: 1, LineItem: 2, Expense: 1, Recipe: 2, PantryUse: 1 });

    const [copied] = await there.receipt.findMany({ include: { lineItems: true, expense: true } });
    expect(copied).toMatchObject({ userId: account.id, imageUrl: `${account.id}/a.jpg`, mimeType: "image/jpeg", merchantName: "Shop", createdAt: receipt.createdAt });
    expect(copied.lineItems).toHaveLength(2);
    expect(copied.lineItems).toContainEqual(expect.objectContaining({ description: "RICE", category: "pantry", scanGuess }));
    expect(copied.expense).toMatchObject({ amountCents: 1568, categoryId: category.id });
    expect((await there.pantryUse.findFirst())?.recipeId).toBe(recipe.id);
    expect(await there.receipt.count()).toBe(1);

    expect(await copy()).toMatchObject({ Receipt: 0, LineItem: 0, Expense: 0, Recipe: 0, PantryUse: 0 });
    expect(await here.receipt.count({ where: { userId: owner.id } })).toBe(1);
  });

  it("turns the local user into a real account and sets its password", async () => {
    const { listAccounts, renameAccount, setPassword } = await import("@/lib/db/accounts");
    const { verifyPassword } = await import("better-auth/crypto");
    const [owner, other] = [await person(), await person()];
    const email = randomEmail("real");
    await here.session.create({ data: { id: randomPassword(), token: randomPassword(), userId: owner.id, expiresAt: new Date(Date.now() + 60_000) } });

    expect(await renameAccount(here, owner.email, other.email)).toMatch(/already/);
    expect(await renameAccount(here, "nobody@example.com", email)).toMatch(/No account/);
    expect(await renameAccount(here, owner.email, email)).toBeNull();
    expect(await setPassword(here, "nobody@example.com", randomPassword())).toBe(false);

    for (const password of [randomPassword(), randomPassword()]) {
      const expiresAt = new Date(Date.now() + 3_600_000);
      await here.verification.create({ data: { id: randomPassword(), identifier: `reset-password:${randomPassword()}`, value: owner.id, expiresAt } });
      expect(await setPassword(here, email, password)).toBe(true);
      const accounts = await here.account.findMany({ where: { userId: owner.id } });
      expect(accounts).toHaveLength(1);
      expect(await verifyPassword({ hash: accounts[0].password!, password })).toBe(true);
    }
    expect(await here.session.count({ where: { userId: owner.id } })).toBe(0);
    expect(await here.verification.count({ where: { value: owner.id } })).toBe(0);
    expect(await listAccounts(here)).toContainEqual(expect.objectContaining({ email, signsInWith: "password" }));
  });
});
