/**
 * The pantry: everything you've bought, grouped by product, with a guess at how much is left.
 *
 * Each purchase is a lot of food. Cooking a recipe takes grams out of the oldest lots first, marking an item
 * used up empties every lot bought before that moment, and a lot older than the product usually keeps
 * (lib/pantry/keeps.ts) is assumed eaten or gone off. What remains is the estimate. It's only as good as the
 * weights it starts from, many of which are themselves estimates.
 */
import { keepsDays } from "@/lib/pantry/keeps";
import type { ItemCategory } from "@/lib/types";

export interface PantryPurchase {
  id: string;
  receiptId: string;
  /** What it is ("Beef chuck roast"), or the receipt text when it wasn't looked up. */
  label: string;
  receiptText: string;
  category: ItemCategory;
  priceCents: number;
  /** Weight bought in grams, printed or estimated; null when unknown. */
  grams: number | null;
  /** Amount as shown on the receipt or guessed: "2 lb", "~20 small tortillas". */
  amountText: string;
  /** Local clock time, stored as UTC like every receipt time. */
  boughtAt: string;
}

export interface PantryUseRecord {
  id: string;
  productKey: string;
  /** Grams taken out; null when the item was marked used up. */
  grams: number | null;
  /** Local clock time, stored as UTC like receipt times. */
  usedAt: string;
  /** The recipe that was cooked, if this use came from cooking. */
  recipeName: string | null;
}

/**
 * plenty / low: on hand, with a known weight left (low is a quarter or less).
 * on_hand: on hand, but how much isn't known. used_up: cooked through or marked used up.
 * likely_gone: older than it usually keeps, so probably eaten or spoiled.
 */
export type PantryStatus = "plenty" | "low" | "on_hand" | "used_up" | "likely_gone";

export interface PantryItem {
  key: string;
  label: string;
  category: ItemCategory;
  /** Newest first. */
  purchases: PantryPurchase[];
  /** Newest first. */
  uses: PantryUseRecord[];
  keepsDays: number;
  status: PantryStatus;
  /** Estimated grams still on hand, when every weight on hand is known. */
  gramsLeft: number | null;
  /** Share of what's on hand that's left, 0 to 1, when the weights are known. */
  fractionLeft: number | null;
  /** When the oldest food still on hand probably goes off. */
  goesOffAt: string | null;
}

const DAY = 86_400_000;

/** How a product is identified across receipts and recipes. */
export function productKey(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, " ");
}

interface Lot {
  grams: number | null;
  left: number | null;
  goesOff: number;
  gone: boolean;
}

function estimateOne(key: string, purchases: PantryPurchase[], uses: PantryUseRecord[], now: number): PantryItem {
  const newestFirst = [...purchases].sort((a, b) => b.boughtAt.localeCompare(a.boughtAt));
  const latest = newestFirst[0];
  const days = keepsDays(`${latest.label} ${latest.receiptText}`, latest.category);

  type Event = { t: number; buy?: PantryPurchase; use?: PantryUseRecord };
  const events: Event[] = [
    ...purchases.map((buy): Event => ({ t: Date.parse(buy.boughtAt), buy })),
    ...uses.map((use): Event => ({ t: Date.parse(use.usedAt), use }))
  ].sort((a, b) => a.t - b.t || (a.buy ? -1 : 1));

  const lots: Lot[] = [];
  for (const e of events) {
    if (e.buy) {
      lots.push({ grams: e.buy.grams, left: e.buy.grams, goesOff: e.t + days * DAY, gone: false });
    } else if (e.use && e.use.grams === null) {
      for (const lot of lots) {
        lot.gone = true;
        lot.left = lot.grams === null ? null : 0;
      }
    } else if (e.use?.grams) {
      // Oldest food first; a lot of unknown weight can't be measured, so it's left as it is.
      let need = e.use.grams;
      for (const lot of lots) {
        if (need <= 0) break;
        if (lot.gone || lot.goesOff <= e.t || lot.left === null) continue;
        const take = Math.min(lot.left, need);
        lot.left -= take;
        need -= take;
        if (lot.left <= 0.5) lot.gone = true;
      }
    }
  }

  const onHand = lots.filter((l) => !l.gone && l.goesOff > now);
  const newest = lots[lots.length - 1];
  let status: PantryStatus;
  let gramsLeft: number | null = null;
  let fractionLeft: number | null = null;
  if (!onHand.length) {
    status = newest.gone ? "used_up" : "likely_gone";
  } else if (onHand.every((l) => l.grams !== null && l.left !== null)) {
    const total = onHand.reduce((s, l) => s + (l.grams ?? 0), 0);
    gramsLeft = onHand.reduce((s, l) => s + (l.left ?? 0), 0);
    fractionLeft = total > 0 ? Math.min(1, gramsLeft / total) : null;
    status = fractionLeft !== null && fractionLeft <= 0.25 ? "low" : "plenty";
  } else {
    status = "on_hand";
  }
  const goesOff = onHand.length ? Math.min(...onHand.map((l) => l.goesOff)) : null;

  return {
    key,
    label: latest.label,
    category: latest.category,
    purchases: newestFirst,
    uses: [...uses].sort((a, b) => b.usedAt.localeCompare(a.usedAt)),
    keepsDays: days,
    status,
    gramsLeft,
    fractionLeft,
    goesOffAt: goesOff === null ? null : new Date(goesOff).toISOString()
  };
}

/** Group purchases into pantry items and estimate what's left of each as of `now` (local clock as UTC). */
export function buildPantry(purchases: PantryPurchase[], uses: PantryUseRecord[], now: number): PantryItem[] {
  const groups = new Map<string, { purchases: PantryPurchase[]; uses: PantryUseRecord[] }>();
  for (const p of purchases) {
    const key = productKey(p.label);
    const group = groups.get(key) ?? { purchases: [], uses: [] };
    group.purchases.push(p);
    groups.set(key, group);
  }
  for (const u of uses) groups.get(u.productKey)?.uses.push(u);
  return [...groups.entries()].map(([key, g]) => estimateOne(key, g.purchases, g.uses, now));
}

/** "1.4 lb", "6 oz", "12 g" for an amount left. */
export function formatAmount(grams: number): string {
  if (grams >= 453.592) return `${(grams / 453.592).toFixed(1).replace(/\.0$/, "")} lb`;
  if (grams >= 14) return `${Math.round(grams / 28.3495) || 1} oz`;
  return `${Math.max(1, Math.round(grams))} g`;
}
