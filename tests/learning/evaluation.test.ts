import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Settings } from "@/lib/learning/category-model";
import lookups from "./invented-lookups.json";
import { REPORTING, TUNING, type InventedReceipt } from "./invented-receipts";
import { PRIVATE_LOOKUPS_DIR, privateReceipts } from "./private-receipts";
import { BASELINE, replay, scanned, type LabelledItem, type Lookup, type Result } from "./replay";

/**
 * Does learning help? Goes through receipts in order, each time predicting a whole receipt before learning from it.
 * EVALUATE=1 npx vitest run tests/learning/evaluation.test.ts prints the table.
 */
const answers = lookups as Record<string, Lookup | null>;

const invented = (receipts: InventedReceipt[], lookup = true): LabelledItem[][] =>
  receipts.map((r) => r.items.map(({ text, category }) => ({ item: scanned(text, lookup ? answers[text] : null), label: category })));

/** Someone who agrees with every starting answer: anything that learning changes is damage. */
const agreeable = (receipts: LabelledItem[][]) => receipts.map((r) => r.map(({ item }) => ({ item, label: item.base })));

const METHODS: Array<[string, Partial<Settings>]> = [
  ["today (no learning)", BASELINE],
  ["remembering corrections only", { useRegression: false }],
  ["regression only", { useMemory: false }],
  ["learned (both)", {}]
];

/** The order of receipts is partly luck, so also average over 50 random orders (always the same 50). */
function overOrders(receipts: LabelledItem[][]): string {
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const saved = Array.from({ length: 50 }, () => {
    const order = receipts.map((r) => [random(), r] as const).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
    return replay(order, BASELINE).corrections - replay(order, {}).corrections;
  }).sort((a, b) => a - b);
  const mean = saved.reduce((a, b) => a + b, 0) / saved.length;
  return `corrections saved over 50 orders: ${mean.toFixed(1)} on average, middle 90% ${saved[2]} to ${saved[47]}`;
}

function report(title: string, receipts: LabelledItem[][]): Record<string, Result> {
  const results = Object.fromEntries(METHODS.map(([name, settings]) => [name, replay(receipts, settings)]));
  if (process.env.EVALUATE) {
    const percent = (wrong: number, of: number) => (of ? `${((100 * (of - wrong)) / of).toFixed(1)}% (${wrong}/${of} wrong)` : "none");
    const lines = Object.entries(results).map(([name, r]) =>
      [
        name.padEnd(30),
        `all ${percent(r.corrections, r.items)}`.padEnd(28),
        `new texts ${percent(r.newCorrections, r.newItems)}`.padEnd(36),
        `fixed ${r.helped}, broke ${r.harmed}`.padEnd(20),
        `per receipt ${r.perReceipt.join(" ")}`
      ].join("")
    );
    console.log(`${title}\n${lines.join("\n")}\n${overOrders(receipts)}`);
  }
  return results;
}

describe("learned categories", () => {
  it("needs fewer corrections on invented receipts that no setting was chosen on", () => {
    const results = report("Invented, for reporting", invented(REPORTING));
    expect(results["learned (both)"].corrections).toBeLessThan(results["today (no learning)"].corrections * 0.8);
    report("Invented, for tuning (flattering: settings were chosen on it)", invented(TUNING));
    report("Invented, for reporting, without Gemini (keyword rules only)", invented(REPORTING, false));
  });

  it("leaves someone alone who never corrects anything", () => {
    for (const set of [REPORTING, TUNING]) expect(replay(agreeable(invented(set)), {}).corrections).toBe(0);
  });

  const real = privateReceipts().flatMap(({ name, receipt, labels }) => {
    const file = path.join(PRIVATE_LOOKUPS_DIR, `${name}.lookup.json`);
    if (!existsSync(file)) return [];
    const found: Array<Lookup | null> = JSON.parse(readFileSync(file, "utf8"));
    return [receipt.items.map((item, i): LabelledItem => ({ item: scanned(item.description, found[i]), label: labels[i] }))];
  });
  it.runIf(real.length)("does no worse on the real receipts on this computer", () => {
    const results = report(`Real receipts (${real.length})`, real);
    report("Real receipts, without Gemini (keyword rules only)", real.map((r) => r.map(({ item, label }) => ({ item: scanned(item.text, null), label }))));
    expect(results["learned (both)"].corrections).toBeLessThanOrEqual(results["today (no learning)"].corrections);
    expect(replay(agreeable(real), {}).corrections).toBe(0);
  });
});
