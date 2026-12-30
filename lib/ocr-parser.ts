export interface ParsedReceiptItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  /** Set when the weight was printed on its own line ("0.22 lb @ 4.79 /lb"). */
  quantityText?: string;
}

export interface ParsedReceipt {
  merchant: string | null;
  purchasedAt: string | null;
  items: ParsedReceiptItem[];
}

/** Stores whose printed name is often misread, in a logo, or only in the footer. */
const KNOWN_STORES = ["Safeway", "Trader Joe's", "Berkeley Bowl", "Nijiya Market", "Whole Foods Market", "Costco", "Walmart"];

// A price ends the line, optionally followed by a tax flag such as "F", "S" or "T" (which OCR may read as a digit).
// The "$" can come back as another symbol, and the flag can be glued on ("1.998 $" is 1.99 S).
const PRICE_AT_END = /(?:^|\s)[^\w\s.,()/@-]?\s?(\d{1,5}\.\d{2})(?!\s?(?:lb|oz|kg|ct)\b)\d?(?:[\s.]*[^\d\s.,%/()-]{1,2}|\s\d)?$/i;
const EXTRA_PRICE = /\s+\$?\d{1,5}[.-]\d{2}$/;
// OCR reads "lb" as "1b", "Ib" or "16", and "@" as almost anything.
const WEIGHT_LINE = /^(\d{1,3}\.\d{2})[\s.]?(?:[l1I|][bBD6])\s?\S{0,2}\s?\$?(\d{1,4}\.\d{2})\s?(?:\/\s?\S{2}(?:\s+(.*))?)?$/;
const COUNT_LINE = /^[\dZ]{1,3}\s?@/;
const QTY_PATTERN = /(\d+(?:\.\d+)?)\s?(x|ct|lb|kg|oz)\b/i;
const DATE_PATTERN = /(?<![\d/-])(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})(?![\d/-])/;
const TIME_PATTERN = /(\d{1,2}:\d{2}(?:\s?[AP]M)?)/i;
const DISCOUNT = /savings|coupon|cash\s?off|discount|-\s?\d+\.\d{2}$/i;
// Costco prints an instant discount under its item: the item's code after a slash, then "19.00-A".
const ITEM_DISCOUNT = /\/\s?\d{4,}\s+(\d{1,4}\.\d{2})\s?-/;
const SUMMARY = /^\W*(?:sub\s?total|(?:sales\s+)?tax|(?:grand\s+)?total|balance|amount due|change|cash|debit|credit|visa|master\s?card|amex)\b/i;
const END_OF_ITEMS = /^\W*(?:sub\s?total|(?:grand\s+)?total|balance|amount due)\b/i;
const TAX_OR_BALANCE = /^\W*(?:tax|balance|total)\W*$/i;

/** Trimmed, non-empty lines with OCR number noise cleaned up. Cells within a row are separated by tabs. */
function cleanLines(fullText: string): string[] {
  const lines = fullText
    .split(/\r?\n/)
    .map((line) => {
      const cells = line.split("\t").map((cell, column) =>
        cell
          .trim()
          .replace(/(\d),\s?(\d{2})(?!\d)/g, "$1.$2") // 1,59 or 1, 59 -> 1.59
          .replace(/^(\d{1,3}):(\d{2})(?=\s?[B-OQ-Z]$)/, column ? "$1.$2" : "$&") // 10:11 F -> 10.11 F (not a time)
          .replace(/(^|[\s$])[OD][OU]?\.(\d{2})\b/g, "$10.$2") // O.99, DU.99 -> 0.99
          .replace(/^[^\s\d]?\s?[ODU]\.(\d{2})(?=$|\s?[A-Z]$)/, column ? "0.$1" : "$&") // a price column's BU.99 is $0.99
      );
      // Text to the right of the price is background clutter in the photo, not part of the receipt.
      const price = cells.map((cell) => PRICE_AT_END.test(cell)).lastIndexOf(true);
      // Digits there could be a misread "You Pay" price, unless this price has its tax flag: that ends the row.
      const isLastColumn = /\d\s?[A-Z]$/.test(cells[price] ?? "");
      if (price > 0 && (isLastColumn || cells.slice(price + 1).every((cell) => !/\d/.test(cell)))) cells.length = price + 1;
      return cells.join(" ").replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);
  return alignSummaryAmounts(lines);
}

const amountAtEnd = (line: string): number | null => {
  const m = line.match(PRICE_AT_END);
  return m ? Number(m[1]) : null;
};

/**
 * On curled paper the tax and balance amounts can slip down a line ("TAX" / "BALANCE 0.20" / "112.86").
 * When the labels and amounts in that block match in number, pair them in order.
 */
function alignSummaryAmounts(lines: string[]): string[] {
  const start = lines.findIndex((line) => TAX_OR_BALANCE.test(line));
  if (start < 0) return lines;
  const labels: string[] = [];
  const amounts: string[] = [];
  let end = start;
  for (; end < lines.length; end++) {
    const m = lines[end].match(PRICE_AT_END);
    const label = m ? lines[end].slice(0, m.index).trim() : lines[end];
    if (label && !TAX_OR_BALANCE.test(label)) break;
    if (label) labels.push(label);
    if (m) amounts.push(m[1]);
  }
  if (!amounts.length || labels.length !== amounts.length) return lines;
  return [...lines.slice(0, start), ...labels.map((label, i) => `${label} ${amounts[i]}`), ...lines.slice(end)];
}

export function parseReceiptText(fullText: string): ParsedReceipt {
  const lines = cleanLines(fullText);
  return { merchant: parseMerchant(lines), purchasedAt: parseDateTime(lines), items: parseItems(lines) };
}

/** The amount printed on the first line whose label matches, in dollars. */
export function findLabelledAmount(fullText: string, label: RegExp): number | null {
  for (const line of cleanLines(fullText)) {
    if (!label.test(line)) continue;
    const amount = amountAtEnd(line);
    if (amount !== null) return amount;
  }
  return null;
}

function parseItems(lines: string[]): ParsedReceiptItem[] {
  const items: ParsedReceiptItem[] = [];
  // A name printed without a price, and a price printed without a name: tilted photos split the two.
  let nameAwaitingPrice: string | null = null;
  let priceAwaitingName: number | null = null;
  let weight: { pounds: string; total: number } | null = null;

  const add = (description: string, lineTotal: number) => {
    const qty = description.match(QTY_PATTERN);
    const item: ParsedReceiptItem = { description, quantity: qty ? Number(qty[1]) : null, unitPrice: null, lineTotal: null };
    setTotal(item, lineTotal);
    if (weight) setWeight(item, weight.pounds);
    weight = null;
    nameAwaitingPrice = null;
    priceAwaitingName = null;
    items.push(item);
  };

  for (const raw of lines) {
    if (items.length && END_OF_ITEMS.test(raw)) break;
    const line = raw.replace(/^[WUV]T\.?\s+/, "");

    const weighed = line.match(WEIGHT_LINE);
    if (weighed) {
      const total = Number(weighed[1]) * Number(weighed[2]);
      const last = items[items.length - 1];
      // Some stores print the weight below the item, others above; the arithmetic tells which.
      if (last && !last.quantityText && Math.abs((last.lineTotal ?? 0) - total) < 0.02) setWeight(last, weighed[1]);
      else weight = { pounds: weighed[1], total };
      if (weighed[3]) priceAwaitingName = amountAtEnd(weighed[3]);
      continue;
    }
    const discount = line.match(ITEM_DISCOUNT);
    if (discount) {
      const amount = Number(discount[1]);
      const item = [...items].reverse().find((i) => (i.lineTotal ?? 0) >= amount);
      if (item) setTotal(item, item.lineTotal! - amount);
      continue;
    }
    if (COUNT_LINE.test(line) || DISCOUNT.test(line) || SUMMARY.test(line)) continue;

    const price = line.match(PRICE_AT_END);
    const name = (price ? line.slice(0, price.index) : line)
      .replace(EXTRA_PRICE, "") // "Price" column before "You Pay"
      .replace(/^(?:[A-Z]\s+)?(?:\d{4,}|[$S]\d{3})\s+/, "") // product code, after Costco's "E" (tax exempt) flag
      .trim();
    const hasName = /[A-Za-z]{2}/.test(name);

    if (price && hasName) {
      add(name, Number(price[1]));
    } else if (price) {
      if (nameAwaitingPrice) add(nameAwaitingPrice, Number(price[1]));
      else priceAwaitingName = Number(price[1]);
    } else if (hasName) {
      if (priceAwaitingName !== null) add(name, priceAwaitingName);
      else nameAwaitingPrice = name;
    }
  }
  return items;
}

function setTotal(item: ParsedReceiptItem, lineTotal: number) {
  item.lineTotal = round2(lineTotal);
  item.unitPrice = item.quantity ? round2(lineTotal / item.quantity) : null;
}

function setWeight(item: ParsedReceiptItem, pounds: string) {
  item.quantityText = `${pounds} lb`;
  item.quantity = Number(pounds);
  if (item.lineTotal !== null) setTotal(item, item.lineTotal);
}

const lettersOf = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");

function parseMerchant(lines: string[]): string | null {
  for (const line of lines) {
    const letters = lettersOf(line.replace(/#.*$/, "").replace(/\s+\S$/, ""));
    const store = KNOWN_STORES.find((s) => editDistance(letters, lettersOf(s)) <= Math.floor(lettersOf(s).length / 6));
    if (store) return store;
  }
  const first = lines[0] ?? "";
  const isAddressOrCode = /^\d{2,}\s+\S+.*\b(?:st|street|ave|avenue|rd|road|blvd|way|dr|drive|university)\b/i.test(first);
  return /[A-Za-z]{2}/.test(first) && !isAddressOrCode ? first : null;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function parseDateTime(lines: string[]): string | null {
  const dated = lines.find((line) => DATE_PATTERN.test(line));
  if (!dated) return null;
  const date = dated.match(DATE_PATTERN)!;
  // Prefer the time printed beside the date; opening hours elsewhere on the receipt are not the purchase time.
  const time =
    dated.slice(date.index! + date[1].length).match(TIME_PATTERN) ??
    lines.filter((line) => !/\bopen|hours/i.test(line)).join(" ").match(TIME_PATTERN);
  return `${date[1]}${time ? ` ${time[1]}` : ""}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
