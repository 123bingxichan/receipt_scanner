import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReceiptItem, ReceiptRecord } from "@/lib/types";

// Runs only when a real Postgres is available: RUN_DB_TESTS=1 npm test
// Scan, correct, approve, scan again, through the real routes (mock OCR, lookups off, real database).
const run = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

const stamp = Date.now();
const emails = ["learner", "other", "gemini", "edits", "old", "broken"].map((name) => `${name}-${stamp}@t.dev`);
const [learner, other, gemini, edits, old, broken] = emails;
let dir: string;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

async function scan(): Promise<ReceiptRecord> {
  const { POST } = await import("@/app/api/receipts/route");
  const form = new FormData();
  form.append("file", new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "r.png", { type: "image/png" }));
  const response = await POST(new NextRequest("http://localhost/api/receipts", { method: "POST", body: form }));
  expect(response.status).toBe(201);
  return (await response.json()).receipt;
}

async function save(receipt: ReceiptRecord, items: Array<Partial<ReceiptItem>>): Promise<ReceiptRecord> {
  const { PATCH } = await import("@/app/api/receipts/[id]/route");
  const { merchant, purchasedAt } = receipt;
  const response = await PATCH(json(`/api/receipts/${receipt.id}`, "PATCH", { merchant, purchasedAt, items }), ctx(receipt.id));
  expect(response.status).toBe(200);
  return (await response.json()).receipt;
}

async function approve(receipt: ReceiptRecord) {
  const { POST } = await import("@/app/api/receipts/[id]/approve/route");
  expect((await POST(json(`/api/receipts/${receipt.id}/approve`, "POST"), ctx(receipt.id))).status).toBe(200);
}

const categoryOf = (receipt: ReceiptRecord, name: string) => receipt.items.find((i) => i.name === name)?.category;
const withCategory = (receipt: ReceiptRecord, name: string, category: ReceiptItem["category"]) =>
  receipt.items.map((i) => (i.name === name ? { ...i, category } : i));

run("learning from corrections", () => {
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "rs-learn-"));
    vi.stubEnv("OCR_PROVIDER", "mock");
    vi.stubEnv("LOCAL_STORAGE_DIR", dir);
  });
  beforeEach(() => vi.stubEnv("DEFAULT_USER_EMAIL", learner));
  afterAll(async () => {
    const { prisma } = await import("@/lib/db/client");
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it("scans again with the corrected category, only for that user, until the receipt is deleted", async () => {
    const first = await scan();
    const name = first.items[0].name;
    const before = categoryOf(first, name);
    expect(before).not.toBe("household");

    // Correcting without approving teaches nothing yet.
    const saved = await save(first, withCategory(first, name, "household"));
    expect(categoryOf(await scan(), name)).toBe(before);

    await approve(saved);
    const again = await scan();
    expect(categoryOf(again, name)).toBe("household");
    for (const item of first.items.slice(1)) expect(categoryOf(again, item.name)).toBe(item.category);

    vi.stubEnv("DEFAULT_USER_EMAIL", other);
    expect(categoryOf(await scan(), name)).toBe(before);

    vi.stubEnv("DEFAULT_USER_EMAIL", learner);
    const { DELETE } = await import("@/app/api/receipts/[id]/route");
    expect((await DELETE(json(`/api/receipts/${first.id}`, "DELETE"), ctx(first.id))).status).toBe(204);
    expect(categoryOf(await scan(), name)).toBe(before);
  });

  it("starts from Gemini's category, remembers it beside the final one and saves the everyday name", async () => {
    vi.stubEnv("DEFAULT_USER_EMAIL", gemini);
    vi.stubEnv("ITEM_LOOKUP", "auto");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const items = ["Onions", "Garlic", "Rice", "Milk", "Eggs"].map((short, i) => ({
      i,
      product: `Organic ${short.toLowerCase()}`,
      short,
      category: "pantry"
    }));
    const reply = { candidates: [{ content: { parts: [{ text: JSON.stringify(items) }] } }] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(reply)));
    try {
      const first = await scan();
      expect(first.items[0]).toMatchObject({ shortName: "Onion", productName: "Organic onions", category: "pantry" });
      await approve(await save(first, first.items.map((i, n) => (n === 0 ? { ...i, category: "produce" as const } : i))));

      const again = await scan();
      expect(again.items.map((i) => i.category)).toEqual(["produce", "pantry", "pantry", "pantry", "pantry"]);
      const { prisma } = await import("@/lib/db/client");
      const saved = await prisma.lineItem.findUniqueOrThrow({ where: { id: again.items[0].id } });
      expect(saved.scanGuess).toMatchObject({ lookup: "pantry", base: "pantry", shown: "produce" });
    } finally {
      vi.unstubAllGlobals();
      vi.stubEnv("ITEM_LOOKUP", "off");
    }
  });

  it("says when the item lookup did not answer, in the scan's response only", async () => {
    vi.stubEnv("DEFAULT_USER_EMAIL", gemini);
    vi.stubEnv("ITEM_LOOKUP", "auto");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "bad key" } }, { status: 403 })));
    try {
      const receipt = await scan();
      expect(receipt.lookupUnavailable).toBe(true);
      expect(receipt.items).toHaveLength(5);
      const { GET } = await import("@/app/api/receipts/[id]/route");
      const later = await (await GET(json(`/api/receipts/${receipt.id}`, "GET"), ctx(receipt.id))).json();
      expect(later.receipt.lookupUnavailable).toBeUndefined();
    } finally {
      warn.mockRestore();
      vi.unstubAllGlobals();
      vi.stubEnv("ITEM_LOOKUP", "off");
    }
    expect((await scan()).lookupUnavailable).toBe(false);
  });

  it("keeps the original guess through edits, reordering, removals and items added by hand", async () => {
    vi.stubEnv("DEFAULT_USER_EMAIL", edits);
    const { prisma } = await import("@/lib/db/client");
    const { listReviewedItems } = await import("@/lib/db/receipts");
    const first = await scan();
    const [renamed, removed, kept] = first.items;

    const items = [
      { ...kept },
      { ...renamed, name: "Typed over", productName: "Something else", category: "beverage" as const },
      { ...kept, id: `new-${stamp}`, name: "Added by hand", category: "household" as const },
      ...first.items.slice(3)
    ];
    const once = await save(first, items);
    expect(once.items.map((i) => i.id)).toContain(renamed.id);
    // Saving twice, as after a failed approval, must not lose anything either.
    const twice = await save(once, once.items);
    await approve(twice);

    const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { email: edits } });
    const reviewed = await listReviewedItems(userId);
    const about = (text: string) => reviewed.filter((r) => r.item.text === text);
    expect(about(renamed.name)).toMatchObject([{ category: "beverage", corrected: true, item: { base: renamed.category } }]);
    expect(about(kept.name)).toMatchObject([{ category: kept.category, corrected: false }]);
    expect(about(removed.name)).toEqual([]);
    expect(about("Added by hand")).toMatchObject([{ category: "household", corrected: false, item: { lookup: null } }]);
  });

  it("matches items by their text for a client that sends no ids, and ignores ids of other receipts", async () => {
    vi.stubEnv("DEFAULT_USER_EMAIL", edits);
    const { prisma } = await import("@/lib/db/client");
    const mine = await scan();
    const theirs = await scan();
    const noIds = await save(mine, mine.items.map((i) => ({ ...i, id: undefined })));
    expect(noIds.items.map((i) => i.id).sort()).toEqual(mine.items.map((i) => i.id).sort());

    const stolen = await save(mine, [{ ...mine.items[0], id: theirs.items[0].id }]);
    expect(stolen.items[0].id).not.toBe(theirs.items[0].id);
    expect(await prisma.lineItem.count({ where: { receiptId: theirs.id } })).toBe(theirs.items.length);
  });

  it("learns nothing misleading from receipts approved before guesses were kept", async () => {
    const { prisma } = await import("@/lib/db/client");
    const { listReviewedItems } = await import("@/lib/db/receipts");
    const user = await prisma.user.create({ data: { email: old } });
    await prisma.receipt.create({
      data: {
        userId: user.id,
        imageUrl: "k",
        status: "APPROVED",
        lineItems: {
          create: [
            { description: "MYSTERY THING", category: "other" },
            { description: "YELLOW ONIONS", category: "produce" },
            { description: "ODD ROW", category: "not-a-category" }
          ]
        }
      }
    });
    expect(await listReviewedItems(user.id)).toMatchObject([
      { item: { text: "YELLOW ONIONS", base: "produce" }, category: "produce", corrected: false }
    ]);
  });

  it("still scans when learning fails", async () => {
    vi.stubEnv("DEFAULT_USER_EMAIL", broken);
    const { prisma } = await import("@/lib/db/client");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const query = vi.spyOn(prisma.lineItem, "findMany").mockRejectedValue(new Error("no history"));
    try {
      expect((await scan()).items.length).toBeGreaterThan(0);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("Learning"), "no history");
    } finally {
      query.mockRestore();
      warn.mockRestore();
    }
  });
});
