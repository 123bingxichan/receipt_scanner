import type { ItemCategory, ReceiptItem, ReceiptRecord } from "@/lib/types";

export { formatUsd } from "@/lib/receipt-utils";

/** Receipt times are the store's printed local time stored as UTC, so show them as UTC, unshifted. */
export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
}

export function formatDateLong(iso: string): string {
  return formatDate(iso, { month: "short", day: "numeric", year: "numeric" });
}

/** A real moment the way receipt times are stored: this device's local clock time at that moment, marked as UTC. */
export function wallTime(moment: number, offsetMinutes = new Date(moment).getTimezoneOffset()): number {
  return moment - offsetMinutes * 60_000;
}

/** Now, as a receipt time. Compare receipt times against this, not Date.now(), so "today" starts at local midnight. */
export const wallNow = () => wallTime(Date.now());

/** The receipt with a time that's right to show: when none was printed, when it was scanned by this device's clock. */
export function withPurchaseTime(receipt: ReceiptRecord, offsetMinutes?: number): ReceiptRecord {
  if (!receipt.dateMissing) return receipt;
  return { ...receipt, purchasedAt: new Date(wallTime(Date.parse(receipt.createdAt), offsetMinutes)).toISOString() };
}

/** A real moment (when something was saved or priced), in the viewer's own time zone. */
export function formatTimestamp(iso: string, withYear = true): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
}

/** "$1.2K" style for chart axes. */
export function formatUsdCompact(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 10_000) return `$${Math.round(dollars / 1000)}K`;
  if (dollars >= 1000) return `$${(dollars / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `$${Math.round(dollars)}`;
}

export const CATEGORIES: Array<{ id: ItemCategory; label: string }> = [
  { id: "produce", label: "Produce" },
  { id: "protein", label: "Protein" },
  { id: "dairy", label: "Dairy & eggs" },
  { id: "pantry", label: "Pantry staples" },
  { id: "beverage", label: "Drinks" },
  { id: "junk_food", label: "Snacks & sweets" },
  { id: "household", label: "Household" },
  { id: "other", label: "Other" }
];

export function categoryLabel(id: ItemCategory): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export const categoryColor = (id: ItemCategory) => `var(--cat-${id})`;

/** What a receipt was mostly for, by spend: "Protein, Produce, Dairy & eggs". */
export function topCategories(receipt: Pick<ReceiptRecord, "items">, count = 3): string {
  const spent = new Map<ItemCategory, number>();
  for (const i of receipt.items) spent.set(i.category, (spent.get(i.category) ?? 0) + i.lineTotalCents);
  return [...spent.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([category]) => categoryLabel(category))
    .join(", ");
}

export const pluralize = (n: number, word: string, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`;

// ---------- items ----------

/** The same words, whatever the case and punctuation: "Butter Quarters - Unsalted" is "BUTTER QUARTERS UNSALTED". */
const sameText = (a: string, b: string) => letters(a) === letters(b);
const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Receipt text for reading: "MAGURO ZANMAI GUMMY" becomes "Maguro zanmai gummy". Text with small letters is left alone. */
const quietly = (text: string) => (/\p{Ll}/u.test(text) ? text : text.charAt(0) + text.slice(1).toLowerCase());

/**
 * What to call an item: the most readable name it has, and below it the next one that says something else.
 * "Chicken thighs" over "Natural bone-in chicken thighs"; the receipt's own text only when nothing better is known.
 */
export function itemNames(item: Pick<ReceiptItem, "name" | "productName" | "shortName">): { title: string; detail?: string } {
  const [title = "", ...rest] = [item.shortName, item.productName, item.name].map((n) => n?.trim() ?? "").filter(Boolean);
  return { title: title === item.name.trim() ? quietly(title) : title, detail: rest.find((n) => !sameText(n, title)) };
}

/** Amounts that weren't printed on the receipt are stored with a leading "~" ("~20 small tortillas"). */
export const isEstimate = (amount: string) => amount.trimStart().startsWith("~");

/** The amount without its "~", for places that mark an estimate in words. */
export const plainAmount = (amount: string) => amount.replace(/^\s*~\s*/, "");

/** "about 20 small tortillas", for reading in a list. */
export const describeAmount = (amount: string) => (isEstimate(amount) ? `about ${plainAmount(amount)}` : amount);

/** Cents from a typed price ("7.5", "$1,204.00", "7,50"); null when it isn't one. Blank is 0. */
export function parseUsd(text: string): number | null {
  let t = text.replace(/[$\s]/g, "");
  if (!t) return 0;
  // A comma is the decimal point on some phone keyboards, unless it groups thousands.
  t = /,\d{1,2}$/.test(t) && !t.includes(".") ? t.replace(",", ".") : t.replace(/,/g, "");
  return /^(?:\d+\.?\d*|\.\d+)$/.test(t) ? Math.round(Number(t) * 100) : null;
}
