import type { ItemCategory } from "@/lib/types";

export { formatUsd } from "@/lib/receipt-utils";

/** Receipt times are the store's printed local time stored as UTC, so show them as UTC, unshifted. */
export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
}

export function formatDateLong(iso: string): string {
  return formatDate(iso, { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Now, the way receipt times are stored: this device's local clock time, marked as UTC. Compare receipt
 * times against this, not Date.now(), so "today" starts at local midnight.
 */
export function wallNow(): number {
  return Date.now() - new Date().getTimezoneOffset() * 60_000;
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

export const pluralize = (n: number, word: string, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`;
