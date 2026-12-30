import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { identifyItems, type ItemIdentity, type ItemToIdentify } from "@/lib/items/lookup";
import { REPORTING, TUNING } from "./invented-receipts";
import { PRIVATE_LOOKUPS_DIR, privateReceipts } from "./private-receipts";

/**
 * Saves the real lookup's answers once, so evaluating costs nothing and always gives the same result.
 * RECORD_LOOKUPS=invented (4 Gemini calls) or RECORD_LOOKUPS=private (one per receipt), with GEMINI_API_KEY set.
 */
const what = process.env.RECORD_LOOKUPS;

const saved = (found: ItemIdentity | null) =>
  found && { productName: found.productName, shortName: found.shortName, category: found.category, source: found.source };

/** Ask Gemini only. An incomplete answer fails here instead of being saved as "not found". */
async function ask(items: ItemToIdentify[], store: string | null) {
  const { found } = await identifyItems(items, store);
  expect(found.filter(Boolean).length).toBeGreaterThan(items.length * 0.8);
  return found.map(saved);
}

describe.runIf(what)("record lookups", () => {
  beforeAll(() => {
    vi.stubEnv("ITEM_LOOKUP", "auto");
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
      if (!String(url).includes("generativelanguage")) return new Response("{}", { status: 503 });
      const response = await real(url, init);
      if (process.env.RAW) appendFileSync(process.env.RAW, JSON.stringify({ status: response.status, body: await response.clone().text() }) + "\n");
      return response;
    });
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.runIf(what === "invented")("invented receipts", { timeout: 600_000 }, async () => {
    const file = path.join(__dirname, "invented-lookups.json");
    const answers: Record<string, unknown> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    for (const set of [TUNING, REPORTING]) {
      const unique = [...new Map(set.flatMap((r) => r.items).map((item) => [item.text, item])).values()];
      const half = Math.ceil(unique.length / 2);
      for (const part of [unique.slice(0, half), unique.slice(half)]) {
        const missing = part.filter((item) => !(item.text in answers));
        if (!missing.length) continue;
        const found = await ask(missing.map((i) => ({ description: i.text, totalCents: i.totalCents, quantityText: null })), null);
        missing.forEach((item, i) => (answers[item.text] = found[i]));
        const lines = Object.entries(answers).map(([text, answer]) => `  ${JSON.stringify(text)}: ${JSON.stringify(answer)}`);
        writeFileSync(file, `{\n${lines.join(",\n")}\n}\n`);
      }
    }
  });

  it.runIf(what === "private")("private receipts", { timeout: 600_000 }, async () => {
    mkdirSync(PRIVATE_LOOKUPS_DIR, { recursive: true });
    for (const { name, receipt } of privateReceipts()) {
      const file = path.join(PRIVATE_LOOKUPS_DIR, `${name}.lookup.json`);
      if (existsSync(file)) continue;
      writeFileSync(file, JSON.stringify(await ask(receipt.items, receipt.merchantName), null, 1));
    }
  });
});
