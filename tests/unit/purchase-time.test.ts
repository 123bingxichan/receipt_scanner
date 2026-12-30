import { describe, expect, it } from "vitest";
import { wallTime, withPurchaseTime } from "@/lib/format";
import type { ReceiptRecord } from "@/lib/types";

// getTimezoneOffset() values: minutes behind UTC, so west is positive.
const PACIFIC_WINTER = 480;
const TOKYO = -540;

const receipt = (over: Partial<ReceiptRecord>): ReceiptRecord => ({
  id: "r1",
  merchant: "",
  purchasedAt: "2026-12-29T01:55:00.000Z",
  createdAt: "2026-12-29T01:55:00.000Z",
  totalCents: 100,
  items: [],
  rawOcrText: "",
  ...over
});

describe("wallTime", () => {
  it("reads as the local clock", () => {
    expect(new Date(wallTime(Date.UTC(2026, 11, 29, 1, 55), PACIFIC_WINTER)).toISOString()).toBe("2026-12-28T17:55:00.000Z");
    expect(new Date(wallTime(Date.UTC(2026, 11, 28, 20, 0), TOKYO)).toISOString()).toBe("2026-12-29T05:00:00.000Z");
  });
});

describe("withPurchaseTime", () => {
  it("puts a receipt without a date on the day it was scanned, where it was scanned", () => {
    // 5:55 PM on Dec 28 in California is already Dec 29 in UTC.
    expect(withPurchaseTime(receipt({ dateMissing: true }), PACIFIC_WINTER).purchasedAt).toBe("2026-12-28T17:55:00.000Z");
  });

  it("leaves a printed date alone, whatever the time zone", () => {
    const printed = receipt({ purchasedAt: "2026-12-20T10:00:00.000Z" });
    expect(withPurchaseTime(printed, PACIFIC_WINTER)).toBe(printed);
  });
});
