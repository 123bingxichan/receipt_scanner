import { describe, expect, it } from "vitest";
import { shortNameFor } from "@/lib/items/short-name";

describe("shortNameFor", () => {
  it("keeps a short suggestion, tidied up", () => {
    expect(shortNameFor("Barq's Root Beer 12-pack", "Root beer")).toBe("Root beer");
    expect(shortNameFor("Whole milk", " milk. ")).toBe("Milk");
    expect(shortNameFor("Yellow onions", "Onions")).toBe("Onion");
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
    ["Organic Fuji Apples (3 lb bag)", "Fuji apple"],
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

  it("has nothing to say without a name", () => {
    expect(shortNameFor(null)).toBeNull();
    expect(shortNameFor(null, "  ")).toBeNull();
  });
});
