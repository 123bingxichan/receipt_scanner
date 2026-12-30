import { describe, expect, it } from "vitest";
import { inferCategory } from "@/lib/categorize";
import { trainCategoryModel, type ReviewedItem, type ScannedItem } from "@/lib/learning/category-model";
import type { ItemCategory } from "@/lib/types";

/** An item Gemini identified; `category` is what it answered. */
const item = (text: string, productName: string, shortName: string, category: ItemCategory): ScannedItem => ({
  text,
  productName,
  shortName,
  lookup: category,
  base: category
});
/** An item only the keyword rules looked at. */
const plain = (text: string): ScannedItem => ({ text, productName: null, shortName: null, lookup: null, base: inferCategory(text) });
const corrected = (scanned: ScannedItem, category: ItemCategory): ReviewedItem => ({ item: scanned, category, corrected: true });
const confirmed = (scanned: ScannedItem): ReviewedItem => ({ item: scanned, category: scanned.base, corrected: false });

const gala = item("ORG GALA APPLES", "Organic Gala apples", "Apple", "pantry");
const fuji = item("FUJI APPLES 3LB", "Fuji apples 3 lb bag", "Apple", "pantry");
const milk = item("WHOLE MILK GAL", "Whole milk", "Milk", "dairy");
const chips = item("KETTLE CHIPS SALT", "Sea salt kettle chips", "Potato chips", "junk_food");
const rice = item("JASMINE RICE 5LB", "Jasmine rice", "Rice", "pantry");
const soap = item("DISH SOAP LEMON", "Lemon dish soap", "Dish soap", "household");
const everything = [gala, fuji, milk, chips, rice, soap];

describe("trainCategoryModel", () => {
  it("changes nothing before there is anything to learn from", () => {
    const model = trainCategoryModel([]);
    for (const i of [...everything, plain("MYSTERY"), plain("MILK")]) expect(model.predict(i)).toBe(i.base);
  });

  it("changes nothing for someone who only confirms", () => {
    const model = trainCategoryModel(everything.map(confirmed));
    for (const i of everything) expect(model.predict(i)).toBe(i.base);
    expect(model.predict(item("SOURDOUGH LOAF", "Sourdough bread", "Bread", "pantry"))).toBe("pantry");
  });

  it("gets the very same item right after one correction, even misread", () => {
    const model = trainCategoryModel([...everything.slice(1).map(confirmed), corrected(gala, "produce")]);
    expect(model.predict(gala)).toBe("produce");
    expect(model.predict({ ...gala, text: "0RG GALA APPLE5" })).toBe("produce");
    expect(model.predict({ ...gala, text: "ORG GALA APPLFS" })).toBe("produce");
  });

  it("goes by the text when the lookup answers differently the next time", () => {
    const model = trainCategoryModel([corrected(gala, "produce")]);
    expect(model.predict({ ...gala, productName: "Gala snack", shortName: "Snack", lookup: "junk_food", base: "junk_food" })).toBe("produce");
  });

  it("carries one correction over to related items and leaves the rest alone", () => {
    const history = [milk, chips, rice, soap].map(confirmed);
    const model = trainCategoryModel([...history, corrected(gala, "produce")]);
    expect(model.predict(fuji)).toBe("produce");
    for (const i of [milk, chips, rice, soap]) expect(model.predict(i)).toBe(i.base);
    // Shares a word with the correction, but is another thing.
    expect(model.predict(item("APPLE JUICE 64OZ", "Apple juice", "Apple juice", "beverage"))).toBe("beverage");
  });

  it("learns the regression itself, not only the memory", () => {
    const model = trainCategoryModel([corrected(gala, "produce")], { useMemory: false });
    expect(model.predict(gala)).toBe("produce");
    expect(model.predict(fuji)).toBe("produce");
  });

  it("learns without the lookup, from receipt text alone", () => {
    const model = trainCategoryModel([corrected(plain("SESAME BRITTLE"), "junk_food")]);
    expect(model.predict(plain("MAPLE BRITTLE"))).toBe("junk_food");
  });

  it("follows the user when they change their mind", () => {
    const model = trainCategoryModel([corrected(gala, "produce"), corrected(gala, "junk_food")]);
    expect(model.predict(gala)).toBe("junk_food");
  });

  it("lets a specific correction stand against a general habit", () => {
    const cracker = (brand: string) => item(`${brand} CRACKERS`, `${brand} crackers`, "Crackers", "junk_food");
    const model = trainCategoryModel([
      ...["RITZ", "WHEAT", "SESAME"].map((brand) => corrected(cracker(brand), "pantry")),
      corrected({ ...cracker("ANIMAL"), base: "junk_food" }, "junk_food")
    ]);
    expect(model.predict(cracker("GRAHAM"))).toBe("pantry");
    expect(model.predict(cracker("ANIMAL"))).toBe("junk_food");
  });

  it("gives the same answers for the same history", () => {
    const history = [...everything.map(confirmed), corrected(gala, "produce")];
    const answers = () => everything.map((i) => trainCategoryModel(history).predict(i));
    expect(answers()).toEqual(answers());
  });

  it("copes with empty names and text in other scripts", () => {
    const odd = [plain(""), plain("12345"), plain("豆腐"), item("???", "", "", "other")];
    const model = trainCategoryModel(odd.map((i) => corrected(i, "protein")));
    expect(model.predict(plain("豆腐"))).toBeDefined();
    expect(trainCategoryModel([]).predict(odd[0])).toBe("other");
  });
});
