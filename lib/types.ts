export type NecessityLevel = "necessary" | "non_necessary" | "unknown";

export type ItemCategory =
  | "produce"
  | "pantry"
  | "junk_food"
  | "household"
  | "protein"
  | "dairy"
  | "beverage"
  | "other";

export interface ReceiptItem {
  id: string;
  /** The text printed on the receipt. */
  name: string;
  /** What the item really is, in full, when it could be looked up ("Natural bone-in chicken thighs"). */
  productName?: string;
  /** The everyday name shown first ("Chicken thigh"). */
  shortName?: string;
  quantityText: string;
  quantityGrams?: number;
  lineTotalCents: number;
  category: ItemCategory;
  necessity: NecessityLevel;
}

export interface ReceiptRecord {
  id: string;
  merchant: string;
  /** The store's local clock time, stored as UTC. */
  purchasedAt: string;
  /**
   * No date was read from the receipt, so purchasedAt is only the moment it was scanned, in real UTC. Show it
   * through withPurchaseTime() (lib/format.ts), which knows the viewer's time zone; the server doesn't.
   */
  dateMissing?: boolean;
  /** What was paid, including tax. */
  totalCents: number;
  taxCents?: number;
  items: ReceiptItem[];
  rawOcrText: string;
  /** Only in the response to a scan: the item lookup didn't answer. */ lookupUnavailable?: boolean;
  createdAt: string;
}
