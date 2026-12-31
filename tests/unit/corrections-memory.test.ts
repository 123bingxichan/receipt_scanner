import { describe, expect, it } from "vitest";
import { Corrections, editDistance, textKey } from "@/lib/learning/memory";

describe("textKey", () => {
  it.each([
    ["ORG BANANAS", "0RG BANANA5"],
    ["WHOLE MILK", "WH0LE M1LK."],
    ["Large Limes", "large 1imes"],
    ["GRUYÈRE", "GRUYERE"]
  ])("%s and %s are the same item", (a, b) => {
    expect(textKey(b)).toBe(textKey(a));
  });

  it("keeps different items apart", () => {
    expect(textKey("GREEN BEANS")).not.toBe(textKey("GREEN PEAS"));
    expect(textKey("豆腐")).not.toBe(textKey("納豆"));
  });
});

describe("editDistance", () => {
  it.each([
    ["", "", 0],
    ["ABC", "ABC", 0],
    ["ABC", "ABD", 1],
    ["ABC", "AC", 1],
    ["KITTEN", "SITTING", 3]
  ])("%s -> %s is %i", (a, b, edits) => {
    expect(editDistance(a, b)).toBe(edits);
    expect(editDistance(b, a)).toBe(edits);
  });
});

describe("Corrections", () => {
  const remember = (...entries: Array<[string, "produce" | "pantry" | "protein"]>) => {
    const corrections = new Corrections();
    for (const [text, category] of entries) corrections.add(text, { category, lookup: null });
    return corrections;
  };

  it("finds the same text and small misreadings of it", () => {
    const corrections = remember(["TOASTED SESAME CRACKERS", "pantry"]);
    expect(corrections.find("TOASTED SESAME CRACKERS", null)).toBe("pantry");
    expect(corrections.find("TOASTED SESAME CRACKER", null)).toBe("pantry");
    expect(corrections.find("TOASTEO SESAME CRACKFRS", null)).toBe("pantry");
    expect(corrections.find("TOASTED COCONUT CHIPS", null)).toBeNull();
  });

  it("wants an exact match for short texts, where one letter makes another product", () => {
    const corrections = remember(["BEETS", "produce"]);
    expect(corrections.find("BEEFS", null)).toBeNull();
    expect(corrections.find("BEET5", null)).toBe("produce");
  });

  it("goes by the latest correction", () => {
    const corrections = remember(["RICE CAKES", "produce"], ["RICE CAKES", "pantry"]);
    expect(corrections.find("RICE CAKES", null)).toBe("pantry");
  });

  it("does not stretch to a similar text that the lookup places differently", () => {
    const corrections = new Corrections();
    corrections.add("SM BEET BUNCH", { category: "pantry", lookup: "produce" });
    expect(corrections.find("SM BEEF BUNCH", "protein")).toBeNull();
    expect(corrections.find("SM BEET BUNCB", "produce")).toBe("pantry");
  });
});
