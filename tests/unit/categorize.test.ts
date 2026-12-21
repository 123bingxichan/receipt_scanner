import { describe, expect, it } from "vitest";
import { inferCategory, inferNecessity } from "@/lib/categorize";

describe("inferCategory", () => {
  it.each([
    ["Yellow Onion", "produce"],
    ["Jasmine Rice", "pantry"],
    ["Soy Sauce", "pantry"],
    ["Doritos Nacho", "junk_food"],
    ["Dish Soap", "household"],
    ["Eggs", "protein"],
    ["Whole Milk", "dairy"],
    ["Sake", "beverage"]
  ])("puts %s in %s", (name, category) => {
    expect(inferCategory(name)).toBe(category);
  });

  it("is case-insensitive", () => {
    expect(inferCategory("MILK")).toBe("dairy");
  });

  it("falls back to other", () => {
    expect(inferCategory("Mystery Item")).toBe("other");
  });

  it("matches whole words, so steak is not tea and eggplant is not egg", () => {
    expect(inferCategory("Ribeye Steak")).toBe("protein");
    expect(inferCategory("Eggplant")).toBe("produce");
  });

  it.each([
    ["MUSHROO", "produce"], // cut short at the receipt's column width
    ["FAGE YGRT GRK", "dairy"], // vowels dropped
    ["GUE WHT CORN TORTL", "pantry"],
    ["GLDFSH XPLSV PIZZA", "junk_food"],
    ["NATURAL BONE IN CKN THIG", "protein"]
  ])("reads receipt shorthand %s as %s", (name, category) => {
    expect(inferCategory(name)).toBe(category);
  });

  it.each([
    ["Peanut Butter", "pantry"],
    ["Coconut Milk", "pantry"],
    ["Green Beans", "produce"],
    ["NBC CHICKEN IN A B", "junk_food"],
    ["COCA COLA CHERRY F", "beverage"],
    ["HOL BUILT PUFF CANDY CAN", "junk_food"]
  ])("prefers the longer phrase: %s is %s", (name, category) => {
    expect(inferCategory(name)).toBe(category);
  });

  it("files fees, deposits and ready meals under other", () => {
    expect(inferCategory("CRV SFTDK 12PK TAX")).toBe("other");
    expect(inferCategory("BAG FEE.")).toBe("other");
    expect(inferCategory("KIMBAP SPICY PORK WITH G")).toBe("other");
  });
});

describe("inferNecessity", () => {
  it("marks staples as necessary", () => {
    expect(inferNecessity("Whole Milk")).toBe("necessary");
    expect(inferNecessity("Jasmine Rice")).toBe("necessary");
  });

  it("marks snacks as non-necessary", () => {
    expect(inferNecessity("Doritos Nacho")).toBe("non_necessary");
    expect(inferNecessity("Cookies")).toBe("non_necessary");
  });

  it("marks sodas non-necessary and junk food over staples", () => {
    expect(inferNecessity("CF DIET COKE")).toBe("non_necessary");
    expect(inferNecessity("NBC CHICKEN IN A B")).toBe("non_necessary");
    expect(inferNecessity("NATURAL BONE IN CKN THIG")).toBe("necessary");
  });

  it("is unknown otherwise", () => {
    expect(inferNecessity("Sake")).toBe("unknown");
  });
});
