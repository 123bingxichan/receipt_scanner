import { describe, expect, it } from "vitest";
import { MAX_ZOOM, zoomAt } from "@/components/zoom";

const start = { zoom: 1, left: 0, top: 300 };

describe("zooming a photo", () => {
  it("keeps the spot under the fingers in place", () => {
    const point = { x: 200, y: 400 };
    const spot = (v: typeof start) => ({ x: (v.left + point.x) / v.zoom, y: (v.top + point.y) / v.zoom });
    const closer = zoomAt(start, 2.5, point);
    expect(closer.zoom).toBe(2.5);
    expect(spot(closer).x).toBeCloseTo(spot(start).x);
    expect(spot(closer).y).toBeCloseTo(spot(start).y);
    expect(zoomAt(closer, 1, point)).toEqual(start);
  });

  it("stays between the whole width and the largest zoom", () => {
    expect(zoomAt(start, 0.2, { x: 0, y: 0 }).zoom).toBe(1);
    expect(zoomAt(start, 50, { x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
    expect(zoomAt({ zoom: 2, left: 0, top: 0 }, 1, { x: 300, y: 300 })).toEqual({ zoom: 1, left: 0, top: 0 });
  });
});
