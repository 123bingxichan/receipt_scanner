import { describe, expect, it } from "vitest";
import { shortNameFor } from "@/lib/items/short-name";

describe("shortNameFor", () => {
  it("keeps a short suggestion, tidied up", () => {
    expect(shortNameFor("Barq's Root Beer 12-pack", "Root beer")).toBe("Root beer");
    expect(shortNameFor("Whole milk", " milk. ")).toBe("Milk");
    expect(shortNameFor("Whole carrots", "Carrots")).toBe("Carrot");
  });

  it("derives a name when the suggestion is missing or not short", () => {
    expect(shortNameFor("Natural Bone-In Chicken Thighs")).toBe("Chicken thigh");
    expect(shortNameFor("Natural Bone-In Chicken Thighs", "Natural bone-in chicken thighs from Trader Joe's")).toBe(
      "Chicken thigh"
    );
  });

  it.each([
    ["Natural bone in chicken thighs", "Chicken thigh"],
    ["Boneless Skinless Chicken Breast, Family Pack", "Chicken breast"],
    ["Butter Quarters - Unsalted", "Butter"],
    ["Organic Fuji Apples (3 lb bag)", "Apple"],
    ["Whole Milk 1 gal", "Whole milk"],
    ["2% Reduced Fat Milk", "Milk"],
    ["Spaghetti with Meat Sauce", "Spaghetti"],
    ["Dried pinto beans", "Pinto beans"],
    ["Sea Salt Potato Chips 8 oz", "Potato chips"],
    ["Kirkland Extra Virgin Olive Oil 2 L", "Kirkland olive oil"],
    ["Doritos", "Doritos"],
    ["Organic", "Organic"],
    ["Asparagus", "Asparagus"],
    ["Hummus", "Hummus"],
    ["Free-Range Large Eggs", "Eggs"]
  ])("%s -> %s", (full, short) => {
    expect(shortNameFor(full)).toBe(short);
  });

  it.each([
    ["Yellow onions", "Yellow onion", "Onion"],
    ["Jumbo red onions", "Red onions", "Onion"],
    ["White mushrooms", "White mushrooms", "Mushrooms"],
    ["Green grapes", "Green grapes", "Grapes"],
    ["Organic yellow onions", undefined, "Onion"],
    ["Russet potatoes 5 lb bag", "Russet potato", "Potato"],
    ["Granny Smith apples", "Granny Smith apple", "Apple"],
    ["Green cabbage", "Green cabbage", "Cabbage"],
    // Without the word these would be something else.
    ["Green onions", "Green onion", "Green onion"],
    ["Sweet potatoes", "Sweet potatoes", "Sweet potato"],
    ["Cherry tomatoes", "Cherry tomatoes", "Cherry tomato"],
    ["Green beans", "Green beans", "Green beans"],
    ["Black beans", "Black beans", "Black beans"],
    ["White bread", "White bread", "White bread"],
    ["Yellow corn tortillas", "Corn tortillas", "Corn tortillas"]
  ])("says what it is, not which kind: %s (%s) -> %s", (full, suggested, short) => {
    expect(shortNameFor(full, suggested)).toBe(short);
  });

  it.each([
    ["Harvest cheddar cheese crackers", "Cheddar cheese", "Cheese crackers"],
    ["Bacon flavored potato chips", "Bacon", "Potato chips"],
    ["Root beer candy", "Root beer", "Root beer candy"],
    // Names of their own, and flavors that come with the kind of thing it is.
    ["Doritos nacho cheese tortilla chips", "Doritos", "Doritos"],
    ["Oreo original cookies", "Oreos", "Oreos"],
    ["Lemon wafer cookies", "Lemon cookies", "Lemon cookies"],
    ["Quest chocolate chip protein bar", "Protein bar", "Protein bar"],
    ["Dill pickle chips", "Pickles", "Pickles"],
    ["Rotisserie chicken", "Chicken", "Chicken"]
  ])("does not name a snack after its flavor: %s (%s) -> %s", (full, suggested, short) => {
    expect(shortNameFor(full, suggested)).toBe(short);
  });

  it.each([
    ["Tuna in olive oil", "Tuna"],
    ["Artichoke hearts in salted water", "Artichoke hearts"],
    ["Chicken in a basket crackers", "Basket crackers"]
  ])("cuts what it is packed in, not what is in its name: %s -> %s", (full, short) => {
    expect(shortNameFor(full)).toBe(short);
  });

  it("has nothing to say without a name", () => {
    expect(shortNameFor(null)).toBeNull();
    expect(shortNameFor(null, "  ")).toBeNull();
  });
});
