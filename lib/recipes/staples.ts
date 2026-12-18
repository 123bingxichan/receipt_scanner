/**
 * Rough Bay Area grocery prices for common ingredients, used only when an ingredient isn't in your
 * receipts and Gemini isn't available. Typical Trader Joe's / Safeway shelf prices in Berkeley, late 2026;
 * they are estimates, so the app labels them that way.
 */
export interface StorePrice {
  store: string;
  packageText: string;
  priceCents: number;
  packageGrams: number;
}

const STAPLES: Array<[RegExp, StorePrice]> = [
  [/powdered sugar|confectioners/, { store: "Safeway", packageText: "2 lb bag", priceCents: 349, packageGrams: 907 }],
  [/brown sugar/, { store: "Safeway", packageText: "2 lb bag", priceCents: 349, packageGrams: 907 }],
  [/sugar/, { store: "Safeway", packageText: "4 lb bag", priceCents: 449, packageGrams: 1814 }],
  [/almond flour/, { store: "Trader Joe's", packageText: "1 lb bag", priceCents: 799, packageGrams: 454 }],
  [/flour/, { store: "Safeway", packageText: "5 lb bag", priceCents: 499, packageGrams: 2268 }],
  [/peanut butter/, { store: "Trader Joe's", packageText: "16 oz jar", priceCents: 299, packageGrams: 454 }],
  [/butter(?!milk)/, { store: "Trader Joe's", packageText: "1 lb (4 sticks)", priceCents: 549, packageGrams: 454 }],
  [/egg/, { store: "Trader Joe's", packageText: "1 dozen large", priceCents: 449, packageGrams: 600 }],
  [/buttermilk/, { store: "Safeway", packageText: "1 qt", priceCents: 349, packageGrams: 970 }],
  [/heavy cream|whipping cream/, { store: "Trader Joe's", packageText: "1 pint", priceCents: 449, packageGrams: 473 }],
  [/milk/, { store: "Trader Joe's", packageText: "1/2 gal", priceCents: 349, packageGrams: 1950 }],
  [/cream cheese/, { store: "Trader Joe's", packageText: "8 oz", priceCents: 279, packageGrams: 227 }],
  [/sour cream|yogurt/, { store: "Trader Joe's", packageText: "16 oz", priceCents: 299, packageGrams: 454 }],
  [/parmesan|parmigiano/, { store: "Trader Joe's", packageText: "8 oz wedge", priceCents: 599, packageGrams: 227 }],
  [/cheese/, { store: "Trader Joe's", packageText: "8 oz", priceCents: 449, packageGrams: 227 }],
  [/kosher salt/, { store: "Safeway", packageText: "3 lb box", priceCents: 499, packageGrams: 1361 }],
  [/salt/, { store: "Safeway", packageText: "26 oz canister", priceCents: 199, packageGrams: 737 }],
  [/black pepper|peppercorn/, { store: "Trader Joe's", packageText: "2 oz grinder", priceCents: 249, packageGrams: 57 }],
  [/baking powder/, { store: "Safeway", packageText: "8.1 oz can", priceCents: 399, packageGrams: 230 }],
  [/baking soda/, { store: "Safeway", packageText: "1 lb box", priceCents: 199, packageGrams: 454 }],
  [/vanilla/, { store: "Trader Joe's", packageText: "4 fl oz bottle", priceCents: 1099, packageGrams: 104 }],
  [/extract/, { store: "Safeway", packageText: "1 fl oz bottle", priceCents: 499, packageGrams: 26 }],
  [/yeast/, { store: "Safeway", packageText: "3 packets (21 g)", priceCents: 249, packageGrams: 21 }],
  [/cornstarch|corn starch/, { store: "Safeway", packageText: "16 oz box", priceCents: 299, packageGrams: 454 }],
  [/cocoa/, { store: "Safeway", packageText: "8 oz can", priceCents: 499, packageGrams: 227 }],
  [/chocolate chip|chocolate/, { store: "Trader Joe's", packageText: "12 oz bag", priceCents: 349, packageGrams: 340 }],
  [/olive oil/, { store: "Trader Joe's", packageText: "1 L bottle", priceCents: 899, packageGrams: 916 }],
  [/oil/, { store: "Safeway", packageText: "48 fl oz bottle", priceCents: 549, packageGrams: 1305 }],
  [/honey/, { store: "Trader Joe's", packageText: "16 oz jar", priceCents: 549, packageGrams: 454 }],
  [/maple syrup/, { store: "Trader Joe's", packageText: "12 fl oz", priceCents: 799, packageGrams: 470 }],
  [/cinnamon|nutmeg|cumin|paprika|chili powder|ground ginger|spice/, { store: "Trader Joe's", packageText: "2 oz jar", priceCents: 249, packageGrams: 57 }],
  [/rice/, { store: "Trader Joe's", packageText: "2 lb bag", priceCents: 299, packageGrams: 907 }],
  [/pasta|spaghetti|penne|macaroni/, { store: "Trader Joe's", packageText: "1 lb", priceCents: 129, packageGrams: 454 }],
  [/oats/, { store: "Trader Joe's", packageText: "32 oz", priceCents: 399, packageGrams: 907 }],
  [/garlic/, { store: "Trader Joe's", packageText: "1 lb", priceCents: 399, packageGrams: 454 }],
  [/onion|shallot/, { store: "Safeway", packageText: "1 lb", priceCents: 149, packageGrams: 454 }],
  [/lemon/, { store: "Trader Joe's", packageText: "1 lemon", priceCents: 69, packageGrams: 100 }],
  [/lime/, { store: "Trader Joe's", packageText: "1 lime", priceCents: 49, packageGrams: 67 }],
  [/chicken/, { store: "Trader Joe's", packageText: "1 lb", priceCents: 549, packageGrams: 454 }],
  [/ground beef|beef/, { store: "Trader Joe's", packageText: "1 lb", priceCents: 699, packageGrams: 454 }],
  [/beans/, { store: "Trader Joe's", packageText: "15 oz can", priceCents: 129, packageGrams: 425 }],
  [/broth|stock/, { store: "Trader Joe's", packageText: "32 fl oz", priceCents: 249, packageGrams: 946 }],
  [/tomato/, { store: "Safeway", packageText: "1 lb", priceCents: 299, packageGrams: 454 }]
];

export function builtinPrice(name: string): StorePrice | null {
  const n = name.toLowerCase();
  return STAPLES.find(([pattern]) => pattern.test(n))?.[1] ?? null;
}
