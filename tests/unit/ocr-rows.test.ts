import { describe, expect, it } from "vitest";
import { overlayToText } from "@/lib/ocr/rows";

const word = (WordText: string, Left: number, Top: number, Width = WordText.length * 18) => ({
  WordText,
  Left,
  Top,
  Width,
  Height: 24
});
const line = (...Words: ReturnType<typeof word>[]) => ({ Words });

describe("overlayToText", () => {
  it("joins a name to the price on the same printed row", () => {
    expect(
      overlayToText([
        line(word("CHUCK", 100, 100), word("ROAST", 220, 100)),
        line(word("GARLIC", 100, 140)),
        line(word("24.13", 600, 101), word("F", 700, 101)),
        line(word("1.05", 600, 139))
      ])
    ).toBe("CHUCK ROAST\t24.13 F\nGARLIC\t1.05");
  });

  it("follows the tilt of the paper instead of the pixel row", () => {
    // Tilted by 0.1: at the price column each row sits about 50 px lower, level with the NEXT name.
    const name = (a: string, b: string, y: number) => line(word(a, 100, y, 100), word(b, 220, y + 12, 100));
    expect(
      overlayToText([
        name("WHITE", "BREAD", 100),
        name("WHOLE", "MILK", 150),
        name("BROWN", "RICE", 200),
        line(word("1.00", 620, 152)),
        line(word("2.00", 620, 202)),
        line(word("3.00", 620, 252))
      ])
    ).toBe("WHITE BREAD\t1.00\nWHOLE MILK\t2.00\nBROWN RICE\t3.00");
  });

  it("returns an empty string without words", () => {
    expect(overlayToText([])).toBe("");
  });
});
