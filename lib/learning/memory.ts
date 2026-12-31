import type { ItemCategory } from "@/lib/types";

/** Digits that OCR mixes up with letters, so "0RG BANANA5" and "ORG BANANAS" are one item. */
const LOOKALIKES: Record<string, string> = { "0": "O", "1": "I", L: "I", "5": "S", "8": "B", "2": "Z", "6": "G" };

/** Receipt text as a key: capitals only, without spaces and punctuation, lookalikes merged. */
export function textKey(text: string): string {
  return text
    .normalize("NFD")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/[01L5826]/g, (ch) => LOOKALIKES[ch]);
}

/** Edits (insert, delete, replace) that turn one text into the other. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length];
}

interface Correction {
  category: ItemCategory;
  /** The lookup's category when the item was corrected. */
  lookup: ItemCategory | null;
}

/** The user's corrections by receipt text; the latest one for a text counts. */
export class Corrections {
  private byKey = new Map<string, Correction>();

  add(text: string, correction: Correction) {
    const key = textKey(text);
    if (!key) return;
    this.byKey.delete(key); // so that the newest is always last
    this.byKey.set(key, correction);
  }

  /** The corrected category of this item, or of one whose text is a misread letter or two away. */
  find(text: string, lookup: ItemCategory | null): ItemCategory | null {
    const key = textKey(text);
    const exact = this.byKey.get(key);
    if (exact) return exact.category;
    // One edit per 8 letters, so that BEEF never becomes BEET.
    const allowed = Math.min(2, Math.floor(key.length / 8));
    if (!allowed) return null;
    let best: Correction | null = null;
    let bestEdits = allowed + 1;
    for (const [known, correction] of [...this.byKey].reverse()) {
      if (Math.abs(known.length - key.length) >= bestEdits) continue;
      // Two similar texts that the lookup places differently are probably different products.
      if (lookup && correction.lookup && lookup !== correction.lookup) continue;
      const edits = editDistance(key, known);
      if (edits < bestEdits) [best, bestEdits] = [correction, edits];
    }
    return best?.category ?? null;
  }
}
