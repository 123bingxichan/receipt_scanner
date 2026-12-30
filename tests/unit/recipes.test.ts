import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateRecipe } from "@/lib/recipes/estimate";
import { candidatePurchases, type Purchase } from "@/lib/recipes/match";
import { parseIngredientLine, parseIngredients } from "@/lib/recipes/parse";

const MADELEINES = `10 Tablespoons (141 g) unsalted butter, cut into pieces
2 large eggs, room temperature
½ cup (100 g) granulated sugar
3 Tablespoons light brown sugar, firmly packed
2 teaspoons vanilla extract
⅛ teaspoon salt
1 ¼ cup (155g) all-purpose flour
Powdered sugar for dusting (optional)`;

const purchase = (over: Partial<Purchase> & Pick<Purchase, "id" | "name">): Purchase => ({
  productName: null,
  priceCents: 500,
  grams: 454,
  purchasedAt: "2026-12-01T00:00:00.000Z",
  ...over
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseIngredientLine", () => {
  it.each([
    ["10 Tablespoons (141 g) unsalted butter, cut into pieces", "unsalted butter", 10, "tbsp", 141, "recipe"],
    ["2 large eggs, room temperature", "large eggs", 2, "each", 100, "converted"],
    ["½ cup (100 g) granulated sugar", "granulated sugar", 0.5, "cup", 100, "recipe"],
    ["3 Tablespoons light brown sugar, firmly packed", "light brown sugar", 3, "tbsp", 41.3, "converted"],
    ["⅛ teaspoon salt", "salt", 0.125, "tsp", 0.8, "converted"],
    ["1 ¼ cup (155g) all-purpose flour", "all-purpose flour", 1.25, "cup", 155, "recipe"],
    ["1 (15 oz) can black beans, drained", "black beans", 1, "can", 425.2, "recipe"],
    ["2-3 cloves garlic, minced", "garlic", 2.5, "clove", 12.5, "converted"],
    ["1 1/2 lb chicken thighs", "chicken thighs", 1.5, "lb", 680.4, "recipe"],
    ["sugar, 200 g", "sugar", 200, "g", 200, "recipe"],
    ["eggs,3,each", "eggs", 3, "each", 150, "converted"]
  ])("%s", (line, name, quantity, unit, grams, gramsFrom) => {
    expect(parseIngredientLine(line)).toMatchObject({ name, quantity, unit, grams, gramsFrom, optional: false });
  });

  it("marks optional lines and keeps unknown amounts as null", () => {
    expect(parseIngredientLine("Powdered sugar for dusting (optional)")).toMatchObject({
      name: "powdered sugar",
      quantity: null,
      grams: null,
      optional: true
    });
    expect(parseIngredientLine("salt and pepper to taste")).toMatchObject({ optional: true });
  });

  it("skips blank lines, headings and a CSV header", () => {
    expect(parseIngredients("item,weight\n\nFor the glaze:\nsugar, 100 g\n").map((l) => l.name)).toEqual(["sugar"]);
  });
});

describe("candidatePurchases", () => {
  const purchases = [
    purchase({ id: "white", name: "WHITE SUGAR", productName: "white sugar" }),
    purchase({ id: "cookies", name: "SUGAR COOKIES", productName: "sugar cookies" }),
    purchase({ id: "corn", name: "ORG CORN FLOUR", productName: "organic corn flour" }),
    purchase({ id: "butter", name: "VC BUTTER UNSALTED", productName: "unsalted butter" })
  ];

  it("ranks by shared words and marks word-for-word matches as sure", () => {
    const sugar = candidatePurchases("granulated sugar", purchases);
    expect(sugar.map((c) => [c.purchase.id, c.sure])).toEqual([
      ["white", true],
      ["cookies", false]
    ]);
    expect(candidatePurchases("unsalted butter", purchases)[0]).toMatchObject({ sure: true });
  });

  it("treats harmless extra words as the same ingredient", () => {
    const eggs = [purchase({ id: "e", name: "UE WHT EGG CAGE FR", productName: "cage-free white eggs" })];
    const salt = [purchase({ id: "s", name: "FINE SEA SALT", productName: "fine sea salt" })];
    expect(candidatePurchases("large eggs", eggs)[0]).toMatchObject({ sure: true });
    expect(candidatePurchases("salt", salt)[0]).toMatchObject({ sure: true });
  });

  it("needs the ingredient's main word: flour isn't butter, and corn flour isn't sure for all-purpose flour", () => {
    expect(candidatePurchases("all-purpose flour", purchases).map((c) => [c.purchase.id, c.sure])).toEqual([
      ["corn", false]
    ]);
    expect(candidatePurchases("vanilla extract", purchases)).toEqual([]);
  });
});

describe("estimateRecipe without Gemini", () => {
  it("prices from your purchases when sure, otherwise from built-in store prices, and skips optional lines", async () => {
    const purchases = [
      purchase({ id: "b", name: "VC BUTTER UNSALTED", productName: "unsalted butter", priceCents: 599, grams: 454 }),
      purchase({ id: "s", name: "WHITE SUGAR", productName: "white sugar", priceCents: 600, grams: 1814 })
    ];
    const estimate = await estimateRecipe(MADELEINES, purchases);
    const byName = Object.fromEntries(estimate.ingredients.map((x) => [x.line.name, x]));

    // 141 g of a $5.99 pound of butter.
    expect(byName["unsalted butter"]).toMatchObject({ costCents: 186, source: { kind: "purchase", purchaseId: "b" } });
    expect(byName["granulated sugar"]).toMatchObject({ costCents: 33, source: { kind: "purchase", purchaseId: "s" } });
    // Not bought: a typical store price.
    expect(byName["all-purpose flour"]).toMatchObject({ costCents: 34, source: { kind: "store", by: "builtin" } });
    expect(byName["large eggs"].source).toMatchObject({ kind: "store", packageText: "1 dozen large" });
    expect(byName["powdered sugar"]).toMatchObject({ costCents: null, line: { optional: true } });

    expect(estimate.usedGemini).toBe(false);
    expect(estimate.unpriced).toBe(0);
    expect(estimate.totalCents).toBe(
      estimate.ingredients.filter((x) => !x.line.optional).reduce((s, x) => s + (x.costCents ?? 0), 0)
    );
  });
});

describe("costing from your own receipts", () => {
  // 2 lb of chuck at $9.99/lb, a 1 lb bag of onions and a 2 oz jar of cumin.
  const purchases = [
    purchase({ id: "chuck", name: "BB CHUCK ROAST", productName: "Beef chuck roast", priceCents: 1998, grams: 907 }),
    purchase({ id: "onion", name: "YELLOW ONION", productName: "Yellow onion", priceCents: 130, grams: 454 }),
    purchase({ id: "cumin", name: "SPICE CUMIN GRND", productName: "Ground cumin", priceCents: 399, grams: 57 })
  ];

  it("is plain math: price per gram you paid times grams used, added up and divided by servings", async () => {
    const e = await estimateRecipe("2 lb chuck roast\n1 lb yellow onion\n1 oz ground cumin", purchases);
    expect(e.ingredients.map((x) => x.source?.kind === "purchase" && x.source.purchaseId)).toEqual(["chuck", "onion", "cumin"]);
    // $19.98 x 907.2 g / 907 g, $1.30 x 453.6 g / 454 g, $3.99 x 28.3 g / 57 g
    expect(e.ingredients.map((x) => x.costCents)).toEqual([1998, 130, 198]);
    expect(e.totalCents).toBe(2326);
    expect(e.unpriced).toBe(0);
    // Cost per serving is the total divided by servings: 4 servings -> $5.82 each.
    expect(Math.round(e.totalCents / 4)).toBe(582);
  });

  it("charges proportionally when the recipe uses more or less than you bought", async () => {
    const e = await estimateRecipe("1 lb chuck roast\n2 lb yellow onion", purchases);
    expect(e.ingredients.map((x) => x.costCents)).toEqual([999, 260]);
  });

  it("knows specific names match but different products don't", () => {
    const pb = [purchase({ id: "cups", name: "REESES PB CUPS", productName: "Peanut butter cups" })];
    expect(candidatePurchases("peanut butter", pb)[0]?.sure ?? false).toBe(false);
    const oil = [purchase({ id: "spray", name: "OLIVE OIL SPRAY", productName: "Olive oil spray" })];
    expect(candidatePurchases("olive oil", oil)[0]?.sure ?? false).toBe(false);
    const evoo = [purchase({ id: "evoo", name: "EVOO", productName: "Extra virgin olive oil" })];
    expect(candidatePurchases("olive oil", evoo)[0]?.sure).toBe(true);
    expect(candidatePurchases("chuck roast", purchases)[0]).toMatchObject({ sure: true, purchase: { id: "chuck" } });
  });
});

describe("estimateRecipe with Gemini", () => {
  const reply = (rows: unknown[]) => ({
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(rows) }] } }] })
  });

  it("uses Gemini's match, its size for a purchase of unknown size, grams it fills in and store prices", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("ITEM_LOOKUP", "auto");
    const fetchMock = vi.fn().mockResolvedValue(
      reply([
        { i: 0, match: "p1", purchase_grams: 227, grams: null, store: { store: "Trader Joe's", package: "8 oz", price: 6.99, package_grams: 227 } },
        { i: 1, match: null, purchase_grams: null, grams: 30, store: { store: "Safeway", package: "1 bunch", price: 1.5, package_grams: 60 } }
      ])
    );
    vi.stubGlobal("fetch", fetchMock);
    const cheese = purchase({ id: "cheese-row", name: "TALAVERA OAXACA", productName: "Oaxaca cheese", priceCents: 699, grams: null });

    const estimate = await estimateRecipe("4 oz oaxaca cheese, shredded\n1 handful cilantro", [cheese]);

    expect(estimate.usedGemini).toBe(true);
    expect(estimate.ingredients[0]).toMatchObject({
      grams: 113.4,
      costCents: 349,
      source: { kind: "purchase", purchaseId: "cheese-row", packageGrams: 227, packageEstimated: true }
    });
    expect(estimate.ingredients[1]).toMatchObject({
      grams: 30,
      gramsFrom: "estimated",
      costCents: 75,
      source: { kind: "store", by: "gemini", store: "Safeway" }
    });
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts[0].text as string;
    expect(prompt).toContain('p1: Oaxaca cheese ("TALAVERA OAXACA"), $6.99, size unknown');
    expect(prompt).toContain("1 handful cilantro | NEED GRAMS | none");
  });

  it("falls back to word matches and built-in prices when Gemini fails", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("ITEM_LOOKUP", "auto");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: { message: "quota" } }) }));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const estimate = await estimateRecipe("100 g sugar", []);

    expect(estimate.usedGemini).toBe(false);
    expect(estimate.ingredients[0]).toMatchObject({ costCents: 25, source: { kind: "store", by: "builtin" } });
    expect(console.warn).toHaveBeenCalled();
  });
});
