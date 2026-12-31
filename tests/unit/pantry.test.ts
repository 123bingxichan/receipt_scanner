import { describe, expect, it } from "vitest";
import { buildPantry, formatAmount, type PantryPurchase, type PantryUseRecord } from "@/lib/pantry/estimate";
import { keepsDays } from "@/lib/pantry/keeps";

const LB = 453.592;
const at = (day: string) => `${day}T12:00:00.000Z`;

const buy = (over: Partial<PantryPurchase> & Pick<PantryPurchase, "id" | "label">): PantryPurchase => ({
  receiptId: "r1",
  receiptText: over.label.toUpperCase(),
  category: "pantry",
  priceCents: 500,
  grams: 907,
  amountText: "2 lb",
  boughtAt: at("2026-12-14"),
  ...over
});
const use = (over: Partial<PantryUseRecord> & Pick<PantryUseRecord, "productKey">): PantryUseRecord => ({
  id: `u-${Math.random()}`,
  grams: null,
  usedAt: at("2026-12-15"),
  recipeName: null,
  ...over
});

describe("keepsDays", () => {
  it("knows roughly how long common groceries keep", () => {
    expect(keepsDays("Beef chuck roast", "protein")).toBe(4);
    expect(keepsDays("Ground beef", "protein")).toBe(2);
    expect(keepsDays("Ground cumin", "pantry")).toBe(365);
    expect(keepsDays("Black pepper", "pantry")).toBe(365);
    expect(keepsDays("Red bell pepper", "produce")).toBe(7);
    expect(keepsDays("Yellow onion", "produce")).toBe(30);
    expect(keepsDays("Cilantro", "produce")).toBe(5);
    expect(keepsDays("Peanut butter", "pantry")).toBe(180);
    expect(keepsDays("Oat milk", "beverage")).toBe(10);
    expect(keepsDays("Corn tortillas GUE WHT CORN TORTL", "pantry")).toBe(14);
    expect(keepsDays("All-purpose flour", "pantry")).toBe(365);
    expect(keepsDays("Something new", "dairy")).toBe(14);
  });
});

describe("buildPantry", () => {
  const chuck = buy({ id: "c1", label: "Beef chuck roast", category: "protein", grams: Math.round(2 * LB) });

  it("starts full and takes out what a cooked recipe used", () => {
    const [item] = buildPantry([chuck], [use({ productKey: "beef chuck roast", grams: LB, recipeName: "Pot roast" })], Date.parse(at("2026-12-16")));
    expect(item.status).toBe("plenty");
    expect(item.gramsLeft).toBeCloseTo(907 - LB, 0);
    expect(item.fractionLeft).toBeCloseTo(0.5, 2);
    expect(item.goesOffAt).toBe(at("2026-12-18"));
  });

  it("calls it low at a quarter or less, and used up when it's all gone", () => {
    const now = Date.parse(at("2026-12-16"));
    expect(buildPantry([chuck], [use({ productKey: "beef chuck roast", grams: 1.6 * LB })], now)[0].status).toBe("low");
    expect(buildPantry([chuck], [use({ productKey: "beef chuck roast", grams: 3 * LB })], now)[0]).toMatchObject({
      status: "used_up",
      gramsLeft: null
    });
    expect(buildPantry([chuck], [use({ productKey: "beef chuck roast" })], now)[0].status).toBe("used_up");
  });

  it("assumes food older than it keeps is gone", () => {
    expect(buildPantry([chuck], [], Date.parse(at("2026-12-19")))[0]).toMatchObject({ status: "likely_gone", goesOffAt: null });
  });

  it("uses the oldest bag first and counts every bag on hand", () => {
    const flour = [
      buy({ id: "f1", label: "All-purpose flour", grams: 907, boughtAt: at("2026-11-01") }),
      buy({ id: "f2", label: "All-purpose flour", grams: 907, boughtAt: at("2026-12-01") })
    ];
    const [item] = buildPantry(flour, [use({ productKey: "all-purpose flour", grams: 1000, usedAt: at("2026-12-10") })], Date.parse(at("2026-12-16")));
    expect(item.purchases.map((p) => p.id)).toEqual(["f2", "f1"]);
    expect(item.gramsLeft).toBe(814);
    expect(item.fractionLeft).toBeCloseTo(814 / 907, 3);
  });

  it("restocks after a used-up mark, and says on hand when the weight is unknown", () => {
    const now = Date.parse(at("2026-12-20"));
    const rice = [
      buy({ id: "r1", label: "Jasmine rice", grams: null, boughtAt: at("2026-11-01") }),
      buy({ id: "r2", label: "Jasmine rice", grams: null, boughtAt: at("2026-12-12") })
    ];
    const marked = [use({ productKey: "jasmine rice", usedAt: at("2026-12-10") })];
    expect(buildPantry(rice, marked, now)[0]).toMatchObject({ status: "on_hand", gramsLeft: null, fractionLeft: null });
    expect(buildPantry(rice.slice(0, 1), marked, now)[0].status).toBe("used_up");
  });

  it("groups by product and ignores uses before anything was bought", () => {
    const items = buildPantry(
      [buy({ id: "a", label: "Yellow onion", grams: 454 }), buy({ id: "b", label: "yellow  Onion ", grams: 454, boughtAt: at("2026-12-15") })],
      [use({ productKey: "yellow onion", grams: 200, usedAt: at("2026-12-01") })],
      Date.parse(at("2026-12-16"))
    );
    expect(items).toHaveLength(1);
    expect(items[0].gramsLeft).toBe(908);
  });
});

describe("formatAmount", () => {
  it("reads like a US grocery label", () => {
    expect(formatAmount(907)).toBe("2 lb");
    expect(formatAmount(680)).toBe("1.5 lb");
    expect(formatAmount(170)).toBe("6 oz");
    expect(formatAmount(5)).toBe("5 g");
  });
});
