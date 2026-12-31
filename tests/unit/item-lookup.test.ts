import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enrichReceipt } from "@/lib/items/enrich";
import { identifyItems, parseGeminiAnswer, searchOpenFoodFacts, sizeToGrams } from "@/lib/items/lookup";
import { extractReceipt } from "@/lib/receipts/extract";

const ITEMS = [
  { description: "TALAVERA OAXACA", totalCents: 699, quantityText: null },
  { description: "EBI MANGETSU", totalCents: 449, quantityText: null }
];

const geminiReply = (text: string) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] })
});
const offReply = (hits: unknown[]) => ({ ok: true, status: 200, json: async () => ({ hits }) });

beforeEach(() => {
  vi.stubEnv("ITEM_LOOKUP", "auto");
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseGeminiAnswer", () => {
  it("reads the JSON array even inside a code fence", () => {
    const text = 'Here you go:\n```json\n[{"i":0,"product":"Oaxaca cheese","size":"8 oz","category":"dairy"}]\n```';
    expect(parseGeminiAnswer(text, 2)).toEqual([
      { productName: "Oaxaca cheese", shortName: "Oaxaca cheese", size: "8 oz", guess: null, grams: null, category: "dairy", source: "gemini" },
      null
    ]);
  });

  it("drops unknown categories, sizes without numbers, nulls and out-of-range lines", () => {
    const text = JSON.stringify([
      { i: 0, product: "Cheese", size: "unknown", category: "cheese" },
      { i: 1, product: null, size: "8 oz", category: "dairy" },
      { i: 7, product: "Ghost", size: null, category: "other" }
    ]);
    expect(parseGeminiAnswer(text, 2)).toEqual([
      { productName: "Cheese", shortName: "Cheese", size: null, guess: null, grams: null, category: null, source: "gemini" },
      null
    ]);
  });

  it("keeps a rough amount guess and an estimated weight", () => {
    const text = JSON.stringify([
      { i: 0, product: "Corn tortillas", size: null, guess: "about 20 small tortillas", grams: 453.6, category: "pantry" },
      { i: 1, product: "Bag fee", size: null, guess: null, grams: -1, category: "other" }
    ]);
    const [tortillas, fee] = parseGeminiAnswer(text, 2);
    expect(tortillas).toMatchObject({ guess: "20 small tortillas", grams: 454 });
    expect(fee).toMatchObject({ guess: null, grams: null });
  });

  it("takes the everyday name, or works one out when the reply has none", () => {
    const text = JSON.stringify([
      { i: 0, product: "Natural bone-in chicken thighs", short: "Chicken thigh", category: "protein" },
      { i: 1, product: "Natural bone-in chicken thighs", category: "protein" }
    ]);
    expect(parseGeminiAnswer(text, 2).map((found) => found?.shortName)).toEqual(["Chicken thigh", "Chicken thigh"]);
  });

  it("returns nothing for a reply that is not JSON", () => {
    expect(parseGeminiAnswer("I could not find these.", 1)).toEqual([null]);
  });
});

describe("sizeToGrams", () => {
  it.each([
    ["8 oz", 227],
    ["1 lb", 454],
    ["500 g", 500],
    ["1.5 kg", 1500],
    ["12 fl oz", null],
    ["1 gal", null],
    ["12 ct", null],
    [null, null]
  ])("%s -> %s", (size, grams) => {
    expect(sizeToGrams(size)).toBe(grams);
  });
});

describe("searchOpenFoodFacts", () => {
  const answer = (hits: unknown[]) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(offReply(hits)));

  // Each of these was a real wrong match before the check got stricter.
  it.each([
    ["FAIRLIFE FF MILK", { product_name: "Chocolate Milk Fairlife", brands: ["xx:fairlife"] }],
    ["FAIRLIFE MILK", { product_name: "Chocolate Milk Fairlife", brands: ["xx:fairlife"] }],
    ["C & H SUGAR", { product_name: "Sugar Cookies, Sugar" }],
    ["DR PEPPER", { product_name: "Pepper" }],
    ["PRODUCE", { product_name: "Producers" }],
    ["JALAPENOS", { product_name: "Sardines With Jalapenos, Jalapenos" }],
    ["SMALL MUSHROOMS", { product_name: "Small Portobello" }],
    ["ONIONS SHALLOTS", { product_name: "Tintern Cheddar with Onions & Shallots" }]
  ])("rejects a product that says more or less than %s", async (line, hit) => {
    answer([hit]);
    expect(await searchOpenFoodFacts(line)).toBeNull();
  });

  it("accepts a match, keeping a description in parentheses and a size with a unit", async () => {
    answer([{ product_name: "Ebi Mangetsu (Shrimp Cracker)", quantity: "2.5 oz", categories_tags: ["en:snacks"] }]);
    expect(await searchOpenFoodFacts("EBI MANGETSU")).toEqual({
      productName: "Ebi Mangetsu (Shrimp Cracker)",
      shortName: "Ebi mangetsu",
      size: "2.5 oz",
      category: "junk_food",
      source: "openfoodfacts"
    });
  });

  it("lets the last word of a long, cut-off line be a prefix, and drops sizes without units", async () => {
    answer([{ product_name: "Pinto beans dried", quantity: "1 NLEA serving" }]);
    expect(await searchOpenFoodFacts("BB PINTO BEANS DRI")).toMatchObject({ productName: "Pinto beans dried", size: null });
  });

  it("adds the brand when the receipt named it but the product name doesn't", async () => {
    answer([{ product_name: "Crunchy", brands: ["xx:cheetos"] }]);
    expect(await searchOpenFoodFacts("CHEETOS CRUNCHY")).toMatchObject({ productName: "Cheetos Crunchy" });
  });
});

describe("identifyItems", () => {
  it("asks Gemini once for the whole receipt, with the store name and Google Search when turned on", async () => {
    vi.stubEnv("GEMINI_SEARCH", "on");
    const fetchMock = vi.fn().mockResolvedValue(
      geminiReply(
        JSON.stringify([
          { i: 0, product: "Oaxaca cheese", size: "8 oz", category: "dairy" },
          { i: 1, product: "Shrimp crackers", size: "2.5 oz", category: "junk_food" }
        ])
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const { found, unavailable } = await identifyItems(ITEMS, "Berkeley Bowl");

    expect(unavailable).toBe(false);
    expect(found.map((f) => f?.productName)).toEqual(["Oaxaca cheese", "Shrimp crackers"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("gemini-3.5-flash-lite:generateContent");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.tools).toEqual([{ google_search: {} }]);
    expect(body.contents[0].parts[0].text).toContain("from Berkeley Bowl");
    expect(body.contents[0].parts[0].text).toContain("0. TALAVERA OAXACA | $6.99");
  });

  it("leaves Google Search off by default, since it needs billing on new keys", async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiReply("[]"));
    vi.stubGlobal("fetch", fetchMock);
    await identifyItems(ITEMS.slice(0, 1), null);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.tools).toBeUndefined();
    expect(body.contents[0].parts[0].text).not.toContain("Search the web");
  });

  it("falls back to Open Food Facts for what Gemini can't place, or when Gemini fails", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      if (String(url).includes("generativelanguage")) return { ok: false, status: 429, json: async () => ({ error: { message: "quota" } }) };
      if (String(url).includes("ebi+mangetsu")) {
        return offReply([{ product_name: "Ebi Mangetsu (Shrimp Cracker)", brands: ["xx:ikko"], categories_tags: ["en:snacks"] }]);
      }
      return offReply([{ product_name: "Talavera tiles", categories_tags: [] }]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { found, unavailable } = await identifyItems(ITEMS, null);

    expect(unavailable).toBe(true);
    // "Talavera tiles" lacks the receipt word "oaxaca", so it is rejected.
    expect(found).toEqual([
      null,
      { productName: "Ebi Mangetsu (Shrimp Cracker)", shortName: "Ebi mangetsu", size: null, category: "junk_food", source: "openfoodfacts" }
    ]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("Gemini failed"), expect.stringContaining("429"));
  });

  it("counts a reply without a list as not answering, but not one broken row", async () => {
    const reply = vi.fn().mockResolvedValue(geminiReply("Sorry, I can't help with that."));
    vi.stubGlobal("fetch", reply);
    expect(await identifyItems(ITEMS, null)).toEqual({ found: [null, null], unavailable: true });

    const rows = [{ i: 0, product: "Oaxaca cheese", grams: "about 200" }, { i: 1, product: "Shrimp crackers" }];
    reply.mockResolvedValue(geminiReply(JSON.stringify(rows)));
    const { found, unavailable } = await identifyItems(ITEMS, null);
    expect(found.map((f) => f?.productName)).toEqual([undefined, "Shrimp crackers"]);
    expect(unavailable).toBe(false);
  });

  it("gives up on both services within 25 seconds", async () => {
    vi.useFakeTimers();
    const started = Date.now();
    // The built-in one runs on real time.
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const abort = new AbortController();
      setTimeout(() => abort.abort(), ms);
      return abort.signal;
    });
    const hangs = vi.fn(
      (_url: unknown, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))))
    );
    vi.stubGlobal("fetch", hangs);
    try {
      const many = Array.from({ length: 30 }, () => ITEMS[0]);
      const result = identifyItems(many, null);
      await vi.runAllTimersAsync();
      expect((await result).unavailable).toBe(true);
      expect(Date.now() - started).toBe(25_000);
      expect(hangs.mock.calls.some(([url]) => String(url).includes("openfoodfacts"))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("skips Gemini without a key and does nothing when lookups are off", async () => {
    const fetchMock = vi.fn().mockResolvedValue(offReply([]));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GEMINI_API_KEY", "");
    // Not set up is not the same as not answering.
    expect((await identifyItems(ITEMS, null)).unavailable).toBe(false);
    expect(fetchMock.mock.calls.every(([url]) => String(url).includes("openfoodfacts"))).toBe(true);

    fetchMock.mockClear();
    vi.stubEnv("ITEM_LOOKUP", "off");
    expect(await identifyItems(ITEMS, null)).toEqual({ found: [null, null], unavailable: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("enrichReceipt", () => {
  it("fills in what the item is, its size in grams and its category, but keeps a printed weight", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        geminiReply(
          JSON.stringify([
            { i: 0, product: "Talavera Oaxaca cheese", short: "Oaxaca cheese", size: "8 oz", category: "dairy" },
            { i: 1, product: "White garlic", size: "1 lb", category: "produce" }
          ])
        )
      )
    );
    const receipt = extractReceipt("Berkeley Bowl\nTALAVERA OAXACA\t6.99 F\n0.22 lb @ 4.79 /lb\nWHITE GARLIC\t1.05 F");

    const { items, lookupUnavailable } = await enrichReceipt(receipt);

    expect(lookupUnavailable).toBe(false);

    expect(items[0]).toMatchObject({
      description: "TALAVERA OAXACA",
      productName: "Talavera Oaxaca cheese",
      shortName: "Oaxaca cheese",
      lookupCategory: "dairy",
      quantityText: "~8 oz",
      quantityGrams: 227,
      category: "dairy"
    });
    expect(items[1]).toMatchObject({ productName: "White garlic", quantityText: "0.22 lb", quantityGrams: 100 });
  });

  it("shows Gemini's amount guess with a ~ when the receipt and package size say nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        geminiReply(
          JSON.stringify([
            { i: 0, product: "White corn tortillas", size: null, guess: "about 20 small tortillas", grams: 450, category: "pantry" },
            { i: 1, product: "Oaxaca cheese", size: "8 oz", guess: "8 oz ball", grams: 227, category: "dairy" }
          ])
        )
      )
    );
    const { items } = await enrichReceipt(extractReceipt("Store\nGUE WHT CORN TORTL\t1.99\nTALAVERA OAXACA\t6.99"));

    expect(items[0]).toMatchObject({ quantityText: "~20 small tortillas", quantityGrams: 450 });
    // A package size beats the guess, but the receipt doesn't say it either.
    expect(items[1]).toMatchObject({ quantityText: "~8 oz", quantityGrams: 227 });
  });

  it("leaves out the ~ only when the receipt line itself gives the amount", async () => {
    const lines = [
      ["CHOBANI PLAIN 32OZ", "32 oz", "32 oz"],
      ["LAYS 7.75 OZ", "7.75 oz", "7.75 oz"],
      ["LACROIX LIME 12PK", "12 pack", "12 pack"],
      ["GENOA SALAMI", "4 oz", "~4 oz"],
      ["7UP", "7 oz", "~7 oz"],
      ["CHOBANI PLAIN 132OZ", "32 oz", "~32 oz"]
    ];
    const answer = lines.map(([, size], i) => ({ i, product: "Something", size, category: "other" }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(geminiReply(JSON.stringify(answer))));
    const items = lines.map(([description]) => ({ ...extractReceipt("Store\nTHING\t1.99").items[0], description, quantityText: null }));

    const enriched = await enrichReceipt({ ...extractReceipt("Store\nTHING\t1.99"), items });

    expect(enriched.items.map((i) => i.quantityText)).toEqual(lines.map(([, , shown]) => shown));
  });

  it("lets a database match fill in only items the keyword rules called other", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) =>
        offReply(
          String(url).includes("mangetsu")
            ? [{ product_name: "Ebi Mangetsu (Shrimp Cracker)", categories_tags: ["en:snacks"] }]
            : [{ product_name: "Yellow onions", quantity: "3 lb", categories_tags: ["en:groceries"] }]
        )
      )
    );
    const { items } = await enrichReceipt(extractReceipt("Store\nEBI MANGETSU\t4.49\nYELLOW ONIONS\t2.10"));

    expect(items[0]).toMatchObject({ productName: "Ebi Mangetsu (Shrimp Cracker)", category: "junk_food" });
    // Keyword rules already said produce; a bag size from the database would be wrong for loose onions.
    expect(items[1]).toMatchObject({ productName: "Yellow onions", category: "produce", quantityText: null });
  });
});
