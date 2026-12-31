import { describe, expect, it } from "vitest";
import { describeAmount, isEstimate, itemNames, parseUsd, plainAmount } from "@/lib/format";

describe("itemNames", () => {
  it("puts the everyday name over the full one", () => {
    expect(
      itemNames({ shortName: "Chicken thighs", productName: "Natural bone-in chicken thighs", name: "NATURAL BONE IN CKN THIG" })
    ).toEqual({ title: "Chicken thighs", detail: "Natural bone-in chicken thighs" });
  });

  it("falls back to the full name, then to the receipt's text", () => {
    expect(itemNames({ productName: "Oden set", name: "ODEN 1PK" })).toEqual({ title: "Oden set", detail: "ODEN 1PK" });
    expect(itemNames({ shortName: "  ", productName: "", name: "bottle Deposl1" })).toEqual({ title: "bottle Deposl1", detail: undefined });
  });

  it("doesn't shout when the receipt's text is all there is", () => {
    expect(itemNames({ name: "MAGURO ZANMAI GUMMY" }).title).toBe("Maguro zanmai gummy");
    expect(itemNames({ name: "" }).title).toBe("");
  });

  it("never shows the same text twice", () => {
    expect(itemNames({ productName: "Butter Quarters - Unsalted", name: "BUTTER QUARTERS UNSALTED" }).detail).toBeUndefined();
    expect(itemNames({ shortName: "Strawberries", productName: "strawberries", name: "STRAWBERRIES 1LB" })).toEqual({
      title: "Strawberries",
      detail: "STRAWBERRIES 1LB"
    });
  });

  it("has an empty title for an item with no names yet", () => {
    expect(itemNames({ name: "" })).toEqual({ title: "", detail: undefined });
  });
});

describe("amounts", () => {
  it("tells estimates from printed amounts", () => {
    expect(isEstimate("~1.5 lb")).toBe(true);
    expect(isEstimate("1.5 lb")).toBe(false);
    expect(plainAmount("~ 1.5 lb")).toBe("1.5 lb");
    expect(describeAmount("~20 small tortillas")).toBe("about 20 small tortillas");
    expect(describeAmount("12 oz")).toBe("12 oz");
  });
});

describe("parseUsd", () => {
  it.each([
    ["7", 700],
    ["7.5", 750],
    ["7.", 700],
    [".99", 99],
    ["$1,204.00", 120400],
    ["1,204", 120400],
    ["7,50", 750],
    ["19.99", 1999],
    ["", 0]
  ])("reads %j", (text, cents) => expect(parseUsd(text)).toBe(cents));

  it.each(["abc", "-3", "1.2.3", "."])("rejects %j", (text) => expect(parseUsd(text)).toBeNull());
});
