import { describe, expect, it } from "vitest";
import { extractReceipt } from "@/lib/receipts/extract";

const items = (text: string) =>
  extractReceipt(text).items.map((i) => [i.description, i.totalCents, i.quantityText] as const);

describe("real receipt formats", () => {
  it("reads tax flags, decimal commas, product codes and weights printed above the item", () => {
    const text = [
      "Berkeley Bowl",
      "CHUCK ROAST\t24.13 F",
      "240418000005",
      "CORN TORTL\t1,59F",
      "0.22 1b @ 4.79 / 1b",
      "WT\tWHITE GARLIC\t1.05 F",
      "57",
      "TAX\t0.00",
      "**** BALANCE\t26.77",
      "MASTERCARD\t26.77"
    ].join("\n");
    expect(items(text)).toEqual([
      ["CHUCK ROAST", 2413, null],
      ["CORN TORTL", 159, null],
      ["WHITE GARLIC", 105, "0.22 lb"]
    ]);
    expect(extractReceipt(text)).toMatchObject({ merchantName: "Berkeley Bowl", taxCents: 0, totalCents: 2677 });
  });

  it("uses the You Pay column, skips discounts and keeps bottle deposits", () => {
    expect(
      items(
        "SAFEWAY S\n4900002934\tCF DIET COKE\t12.99\t0.00 B\n9412\tCRV SFTDK 12PK TAX\t0.60\t0.60 B\nMember Savings -12.99\nGREEN BEANS\t1.26\t1.26 S\nWT\t0.36 lb @ $3.49 /lb"
      )
    ).toEqual([
      ["CF DIET COKE", 0, null],
      ["CRV SFTDK 12PK TAX", 60, null],
      ["GREEN BEANS", 126, "0.36 lb"]
    ]);
  });

  it("pairs a price that slipped onto a neighbouring line", () => {
    expect(items("Shop\nPARMESAN\n250632000002\t7.54 F\n0.06 lb @ 40.99 /lb\t2.46 F\nMATCHA")).toEqual([
      ["PARMESAN", 754, null],
      ["MATCHA", 246, "0.06 lb"]
    ]);
    expect(extractReceipt("Shop\nMILK 5.00\nTAX\n**** BALANCE\t0.20\n5.20")).toMatchObject({
      taxCents: 20,
      totalCents: 520
    });
  });

  it("finds the store in the footer and the time beside the date, not the opening hours", () => {
    const r = extractReceipt(
      "1885 University Ave.\nOPEN 8:00AM TO 9:00PM DAILY\nLIME EACH\t$0.98\nBalance to pay\t$0.98\n0186\t06-25-2026 19:37\nTRADER JOE'S"
    );
    expect(r.merchantName).toBe("Trader Joe's");
    expect(r.purchasedAt?.toISOString()).toBe("2026-06-25T19:37:00.000Z");
  });

  it("does not mistake a package size for a price", () => {
    expect(items("Shop\nCOFFEE 12.50 oz")).toEqual([]);
  });
});
