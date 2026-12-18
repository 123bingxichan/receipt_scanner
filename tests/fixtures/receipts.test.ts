import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { inferCategory, inferNecessity } from "@/lib/categorize";
import { extractReceipt } from "@/lib/receipts/extract";
import { itemSchema } from "@/lib/receipts/validation";

// Hand-labelled receipt fixtures. See tests/fixtures/receipts/README.md.
const DIR = path.join(process.cwd(), "tests", "fixtures", "receipts");

const cents = z.number().int().nullable().optional();

const expectedSchema = z
  .object({
    note: z.string().optional(),
    knownFailing: z.array(z.enum(["header", "items", "categories"])).default([]),
    merchant: z.string().nullable().optional(),
    purchasedAt: z.string().datetime().nullable().optional(),
    subtotalCents: cents,
    taxCents: cents,
    totalCents: cents,
    items: z
      .array(
        z
          .object({
            description: z.string().min(1),
            quantityText: z.string().nullable().optional(),
            totalCents: z.number().int(),
            category: itemSchema.shape.category.optional(),
            necessity: itemSchema.shape.necessity.optional()
          })
          .strict()
      )
      .optional()
  })
  .strict();

type Expected = z.infer<typeof expectedSchema>;
type Aspect = "header" | "items" | "categories";

function readExpected(name: string): { data: Expected } | { error: string } {
  try {
    const raw = JSON.parse(readFileSync(path.join(DIR, `${name}.expected.json`), "utf8"));
    const parsed = expectedSchema.safeParse(raw);
    if (parsed.success) return { data: parsed.data };
    return { error: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("\n") };
  } catch (e) {
    return { error: `Not valid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
}

const SUFFIX = ".expected.json";
const names = existsSync(DIR)
  ? readdirSync(DIR)
      .filter((f) => f.endsWith(SUFFIX))
      .map((f) => f.slice(0, -SUFFIX.length))
      .sort()
  : [];

it("has at least one fixture", () => {
  expect(names.length).toBeGreaterThan(0);
});

describe.each(names)("receipt fixture %s", (name) => {
  const result = readExpected(name);
  if ("error" in result) {
    it("has a valid expected file", () => {
      throw new Error(`${name}${SUFFIX} is invalid:\n${result.error}`);
    });
    return;
  }
  const exp = result.data;

  // Aspects listed in "knownFailing" must currently fail; the suite goes red when one starts passing.
  const aspect = (a: Aspect): ((name: string, fn: () => void) => void) =>
    exp.knownFailing.includes(a) ? it.fails : it;

  it("has a valid expected file", () => {
    expect(exp).toBeDefined();
  });

  const wantedHeader = {
    merchant: exp.merchant,
    purchasedAt: exp.purchasedAt,
    subtotalCents: exp.subtotalCents,
    taxCents: exp.taxCents,
    totalCents: exp.totalCents
  };
  const headerKeys = (Object.keys(wantedHeader) as Array<keyof typeof wantedHeader>).filter(
    (k) => wantedHeader[k] !== undefined
  );

  const ocrPath = path.join(DIR, `${name}.ocr.txt`);
  if (existsSync(ocrPath)) {
    const actual = extractReceipt(readFileSync(ocrPath, "utf8"));

    if (headerKeys.length) {
      aspect("header")("merchant, date and totals", () => {
        const gotHeader = {
          merchant: actual.merchantName,
          purchasedAt: actual.purchasedAt?.toISOString() ?? null,
          subtotalCents: actual.subtotalCents,
          taxCents: actual.taxCents,
          totalCents: actual.totalCents
        };
        expect(Object.fromEntries(headerKeys.map((k) => [k, gotHeader[k]]))).toEqual(
          Object.fromEntries(headerKeys.map((k) => [k, wantedHeader[k]]))
        );
      });
    }

    if (exp.items) {
      const wantedItems = exp.items;
      aspect("items")("line items", () => {
        const got = actual.items.map((item, n) => ({
          description: item.description,
          totalCents: item.totalCents,
          ...(wantedItems[n]?.quantityText !== undefined && { quantityText: item.quantityText })
        }));
        const want = wantedItems.map(({ description, totalCents, quantityText }) => ({
          description,
          totalCents,
          ...(quantityText !== undefined && { quantityText })
        }));
        expect(got).toEqual(want);
      });
    }
  } else if (headerKeys.length || exp.items) {
    it.todo(`header and items need ${name}.ocr.txt (run the OCR recorder)`);
  }

  // Runs on your hand-written item names, so it tests categorization alone, not OCR or parsing.
  const labelled = (exp.items ?? []).filter((i) => i.category !== undefined || i.necessity !== undefined);
  if (labelled.length) {
    aspect("categories")("categories and necessity from item names", () => {
      const got = labelled.map(({ description, category, necessity }) => ({
        description,
        ...(category && { category: inferCategory(description) }),
        ...(necessity && { necessity: inferNecessity(description) })
      }));
      const want = labelled.map(({ description, category, necessity }) => ({
        description,
        ...(category && { category }),
        ...(necessity && { necessity })
      }));
      expect(got).toEqual(want);
    });
  }
});
