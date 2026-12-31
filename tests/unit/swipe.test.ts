import { describe, expect, it } from "vitest";
import { dragOffset, dragSpeed, restsOpen, REVEAL, swipeAxis } from "@/components/swipe";

describe("swipeAxis", () => {
  it("waits until the finger has clearly moved", () => {
    expect(swipeAxis(-5, 3)).toBeNull();
    expect(swipeAxis(-9, 3)).toBe("x");
    expect(swipeAxis(2, 12)).toBe("y");
  });

  it("treats a diagonal as scrolling", () => {
    expect(swipeAxis(-20, 20)).toBe("y");
    expect(swipeAxis(-20, 18)).toBe("y");
    expect(swipeAxis(-20, 10)).toBe("x");
  });
});

describe("dragOffset", () => {
  it("follows the finger left, and never moves right of closed", () => {
    expect(dragOffset(-40)).toBe(-40);
    expect(dragOffset(30)).toBe(0);
  });

  it("resists past the button instead of sliding away", () => {
    expect(dragOffset(-REVEAL - 40)).toBe(-REVEAL - 10);
    expect(dragOffset(-2000)).toBe(-REVEAL - 40);
  });
});

describe("restsOpen", () => {
  it("opens past half way and closes before it", () => {
    expect(restsOpen(-REVEAL * 0.6, 0)).toBe(true);
    expect(restsOpen(-REVEAL * 0.4, 0)).toBe(false);
  });

  it("lets a flick decide, in either direction", () => {
    expect(restsOpen(-15, -0.8)).toBe(true);
    expect(restsOpen(-REVEAL, 0.8)).toBe(false);
  });
});

describe("dragSpeed", () => {
  it("looks at the last 100 ms only", () => {
    const samples = [{ x: 300, t: 0 }, { x: 200, t: 100 }, { x: 190, t: 180 }, { x: 150, t: 220 }];
    expect(dragSpeed(samples, { x: 150, t: 230 })).toBeCloseTo(-40 / 50);
  });

  it("is still when the finger paused before lifting, or never moved", () => {
    expect(dragSpeed([{ x: 300, t: 0 }, { x: 200, t: 50 }], { x: 200, t: 400 })).toBe(0);
    expect(dragSpeed([], { x: 200, t: 400 })).toBe(0);
  });
});
