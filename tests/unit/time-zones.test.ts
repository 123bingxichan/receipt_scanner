import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usedAtInput } from "@/lib/pantry/validation";
import { extractReceipt } from "@/lib/receipts/extract";

/**
 * Receipt and pantry times are the person's own clock time, stored as if it were UTC. Vercel's servers run
 * in UTC and can't be given another time zone, so the server must never work out "now" for a person itself:
 * the browser does, and sends it.
 */
const SERVER_ZONES = ["UTC", "America/Los_Angeles", "Asia/Tokyo"];
afterEach(() => vi.unstubAllEnvs());

describe("the server's time zone", () => {
  it.each(SERVER_ZONES)("doesn't matter for receipt dates and pantry times (%s)", (zone) => {
    vi.stubEnv("TZ", zone);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    expect(extractReceipt("Shop\n10/03/2026 6:45 PM\nMilk 4.69\nTOTAL 4.69").purchasedAt?.toISOString()).toBe("2026-10-03T18:45:00.000Z");
    // What browsers send anywhere on Earth, from Hawaii (-10) to Kiribati (+14).
    for (const offset of [-10, -8, -7, 0, 5.5, 9, 14]) {
      const wall = new Date(Date.now() + offset * 3_600_000).toISOString();
      expect(usedAtInput.parse(wall).toISOString()).toBe(wall);
    }
  });

  it("isn't used for a person's clock time: only browser code calls wallNow()", () => {
    const files = ["app", "components", "lib"].flatMap((dir) =>
      readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f.replaceAll("\\", "/")}`)
    );
    const callers = files.filter((f) => f !== "lib/format.ts" && /\bwallNow\b/.test(readFileSync(f, "utf8")));
    expect(callers.length).toBeGreaterThan(0);
    for (const file of callers) expect([file, /^"use client";/.test(readFileSync(file, "utf8"))]).toEqual([file, true]);
  });
});
