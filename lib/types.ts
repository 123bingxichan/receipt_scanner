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
  purchasedAt: string;
  /** What was paid, including tax. */
  totalCents: number;
  taxCents?: number;
  items: ReceiptItem[];
  rawOcrText: string;
  /** Only in the response to a scan: the item lookup didn't answer. */ lookupUnavailable?: boolean;
  createdAt: string;
}
