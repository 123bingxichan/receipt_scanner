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

  it("reads prices whose decimal point came back as a comma and space or a colon", () => {
    const text = "Shop\n0.31.1b e 1.69 / 1D\nWT\tSM GRANNY SMTH APP\t0.52 F\nGREEN ONIONS\t0, 99 F\nCHOICE ANGUS SRLN\t10:11 F";
    expect(items(text)).toEqual([
      ["SM GRANNY SMTH APP", 52, "0.31 lb"],
      ["GREEN ONIONS", 99, null],
      ["CHOICE ANGUS SRLN", 1011, null]
    ]);
    expect(items("Shop\nOPEN DAILY\t9:00 A\nCLOSES\t9:00 P")).toEqual([]);
  });

  it("takes Costco's instant discounts off the item above and drops its flags and codes", () => {
    const text = [
      "COSTCO WHOLESALE",
      "E\t1243864 O.N. GS WHEY\t84.99 A",
      "E 0000404469 /1243864\t19.00-A",
      "1951871 WILDEKOREAN",
      "E\t9.99",
      "1165418 KS CAB 3L\t13.99 A",
      "3300000000 CA REDEMP VA\t0.25 A\t1038",
      "E\t10068516\tJMBO MEATBAL\t13.99",
      "E 0000405117\t/1006856\t3.50 -",
      "1927215 ORGCREATINE\t19.99A",
      "REMIUM",
      "0404687 /1927215\t5.00 - A\tET ONIO",
      "SUBTOTAL\t115.70",
      "TAX\t12.29"
    ].join("\n");
    expect(items(text)).toEqual([
      ["O.N. GS WHEY", 6599, null],
      ["WILDEKOREAN", 999, null],
      ["KS CAB 3L", 1399, null],
      ["CA REDEMP VA", 25, null],
      ["JMBO MEATBAL", 1049, null],
      ["ORGCREATINE", 1499, null]
    ]);
  });

  it("does not take the Price column when the You Pay price is unreadable", () => {
    expect(items("Shop\nBARQS ROOT BEER\t13.99\t0 00 B")).toEqual([]);
  });

  it("does not mistake a package size for a price", () => {
    expect(items("Shop\nCOFFEE 12.50 oz")).toEqual([]);
  });
});
