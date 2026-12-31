import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pngFile } from "../helpers/photo";
import { params, randomEmail, siteRequest } from "../helpers/people";

// Runs only when a real Postgres is available: RUN_DB_TESTS=1 npm test
// Text and numbers the database can't hold are the sender's mistake (400), not a crash (500).
const run = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

type Handler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>;

const readText = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock("@/lib/ocr", async (original) => ({ ...(await original<object>()), getOcrProvider: () => ({ extractText: readText }) }));

/** A NUL, and half of a surrogate pair. Postgres stores neither. */
const UNSTORABLE = ["\u0000", "\ud800"];

run("input the database can't hold", () => {
  let dir: string;
  let receiptId: string;
  let recipeId: string;
  const email = randomEmail("bad-input");

  async function send(file: string, method: string, body?: unknown, id = "x", url = "/api/x") {
    const route = (await import(`@/app/api/${file}/route`)) as Record<string, Handler>;
    // This computer's own address, to act as its local user.
    const headers = { host: "localhost:3000", ...(method === "GET" ? {} : { origin: "http://localhost:3000" }) };
    return route[method](siteRequest(url, method, { body, headers }), params(id));
  }
  async function scan(text: string, name = "r.png") {
    readText.mockResolvedValue(text);
    const form = new FormData();
    form.append("file", pngFile(name));
    return send("receipts", "POST", form);
  }

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "rs-bad-input-"));
    vi.stubEnv("DEFAULT_USER_EMAIL", email);
    vi.stubEnv("STORAGE_PROVIDER", "local");
    vi.stubEnv("LOCAL_STORAGE_DIR", dir);
    // Pricing never leaves this computer in tests.
    vi.stubEnv("GEMINI_API_KEY", "");
    receiptId = (await (await scan("SHOP\n10/03/2026\nMILK 4.69\nTAX 1.00\nTOTAL 5.69")).json()).receipt.id;
    recipeId = (await (await send("recipes", "POST", { name: "Rice", servings: 2, ingredientsText: "1 cup rice" })).json()).recipe.id;
  });

  afterAll(async () => {
    const { prisma } = await import("@/lib/db/client");
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
    await rm(dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  const item = { name: "MILK", quantityText: "1 gal", lineTotalCents: 469, category: "dairy", necessity: "necessary" };
  const receipt = (changes: object = {}, itemChanges: object = {}) => ({
    merchant: "Shop", purchasedAt: "2026-10-03T12:00:00.000Z", items: [{ ...item, ...itemChanges }], ...changes
  });

  it("takes the plain versions of everything tried below", async () => {
    expect((await send("receipts/[id]", "PATCH", receipt(), receiptId)).status).toBe(200);
    expect((await send("recipes/[id]", "PATCH", { name: "Red rice", sourceUrl: "https://example.com/r" }, recipeId)).status).toBe(200);
    expect((await send("pantry/uses", "POST", { productKey: "milk" })).status).toBe(201);
  });

  it.each(UNSTORABLE)("refuses text with %j in it, in every field", async (bad) => {
    const text = `a${bad}b`;
    const receipts = [
      receipt({ merchant: text }),
      ...["id", "name", "productName", "shortName", "quantityText"].map((field) => receipt({}, { [field]: text }))
    ];
    for (const body of receipts) expect((await send("receipts/[id]", "PATCH", body, receiptId)).status).toBe(400);
    for (const body of [{ name: text }, { ingredientsText: text }, { sourceUrl: `https://example.com/${text}` }]) {
      expect((await send("recipes/[id]", "PATCH", body, recipeId)).status).toBe(400);
      expect((await send("recipes", "POST", { name: "Rice", servings: 2, ingredientsText: "rice", ...body })).status).toBe(400);
    }
    expect((await send("recipes/estimate", "POST", { ingredientsText: text })).status).toBe(400);
    expect((await send("pantry/uses", "POST", { productKey: text })).status).toBe(400);
  });

  it("refuses such text as the id in an address", async () => {
    for (const [file, methods] of Object.entries({
      "receipts/[id]": ["GET", "PATCH", "DELETE"],
      "receipts/[id]/approve": ["POST"],
      "receipts/[id]/image": ["GET"],
      "recipes/[id]": ["GET", "PATCH", "DELETE"],
      "recipes/[id]/cook": ["GET", "POST", "DELETE"],
      "pantry/uses/[id]": ["DELETE"]
    })) {
      for (const method of methods) {
        const body = method === "PATCH" ? (file.startsWith("receipts") ? receipt() : { name: "Rice" }) : undefined;
        const response = await send(file, method, body, "a\u0000b", "/api/x/a%00b");
        expect([file, method, response.status]).toEqual([file, method, 400]);
      }
    }
  });

  it("refuses amounts, weights and dates that are too large", async () => {
    const million = { ...item, lineTotalCents: 100_000_000 };
    for (const body of [
      receipt({ items: Array(30).fill(million) }),
      receipt({}, { quantityGrams: 9e12 }),
      receipt({}, { quantityGrams: 2 ** 31 }),
      receipt({ purchasedAt: "0000-01-01T00:00:00.000Z" })
    ]) {
      expect((await send("receipts/[id]", "PATCH", body, receiptId)).status).toBe(400);
    }
  });

  it("still saves a scan whose text or numbers were misread as impossible ones", async () => {
    const response = await scan("SHOP\u0000\n10/03/2026\nRICE 99999999 lb 4.69\nMILK 99999999999.99\nTAX 99999999999.99\nTOTAL 99999999999.99", "r\u0000.png");
    expect(response.status).toBe(201);
    const { receipt: saved } = await response.json();
    // And what it shows can be saved as it is.
    const items = saved.items.map((i: Record<string, unknown>) => ({ ...item, id: i.id, name: i.name, quantityGrams: i.quantityGrams, lineTotalCents: i.lineTotalCents }));
    expect((await send("receipts/[id]", "PATCH", receipt({ items }), saved.id)).status).toBe(200);
  });
});
