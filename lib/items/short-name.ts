import { matchCategory } from "@/lib/categorize";

/** Words that describe a product without saying what it is. */
const FILLER = new Set([
  ..."organic natural naturally fresh premium quality select choice prime usda angus fancy gourmet artisan original classic".split(" "),
  ..."traditional authentic signature finest healthy everyday value brand style variety assorted assortment imported local".split(" "),
  ..."farm raised wild caught cage free range grass fed pasture non gmo vegan kosher halal certified".split(" "),
  ..."bone in on boneless skinless skin trimmed sliced slices shredded grated diced chopped cut cubed crumbled peeled pitted".split(" "),
  ..."bunched bunch loose bulk each raw frozen unsalted salted unsweetened roasted dried".split(" "),
  ..."large extra jumbo giant small medium mini baby bite size sized family party pack packs bag box can jar bottle quarters".split(" ")
]);

/** Bought by the piece, so named in the singular. What comes as many in a pack stays plural ("Black beans"). */
const BY_THE_PIECE = new Set(
  (
    "apple apricot avocado banana beet cabbage carrot cauliflower cucumber eggplant grapefruit jalapeno kiwi leek lemon lime " +
    "mango melon nectarine onion orange papaya peach pear pepper persimmon pineapple plum pomegranate potato radish shallot " +
    "squash tomato turnip watermelon yam zucchini thigh breast drumstick wing leg roast steak chop rib shank fillet loin bar"
  ).split(" ")
);

/** Produce whose colors and varieties only say which kind it is: a Gala apple is an apple. */
const PLAIN_PRODUCE = /\b(?:onion|potato|garlic|apple|pear|orange|peach|nectarine|plum|grape|tomato|avocado|mushroom|cabbage|corn)(?:e?s)?$/i;
/** "Green" is not among them because of green onions. Neither is "cherry" (tomatoes), "sweet" (potatoes) or "napa". */
const WHICH_KIND = new RegExp(
  "^(?:(?:yellow|red|white|brown|purple|golden|russet|yukon|gold|gala|fuji|honeycrisp|granny|smith|pink|lady|delicious|" +
    "bartlett|bosc|anjou|navel|valencia|hass|roma|heirloom)\\s+)+",
  "i"
);

/** "Yellow onion" -> "Onion", but "Green onion" and "White bread" stay. */
function withoutKind(name: string): string {
  return PLAIN_PRODUCE.test(name) ? name.replace(WHICH_KIND, "").replace(/^green\s+(?!onions?$)/i, "") : name;
}

/** What a packaged snack or sweet is; whatever stands before it is a brand or flavor. */
const KIND = /\b(?:crackers?|chips|crisps|cookies?|biscuits?|wafers?|pretzels?|popcorn|puffs|candy|candies|gum|gummies|cereal|bars?)$/i;

function byThePiece(word: string): string {
  const lower = word.toLowerCase();
  for (const ending of ["s", "es"]) {
    if (lower.endsWith(ending) && BY_THE_PIECE.has(lower.slice(0, -ending.length))) return word.slice(0, -ending.length);
  }
  return word;
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The everyday name, from the lookup's suggestion when it works as one, otherwise derived from the full name:
 * "Natural Bone-In Chicken Thighs" -> "Chicken thigh". Null when there is nothing to go on.
 *
 * It says what the thing is, not which kind: yellow onions are "Onion". A word that makes it a different food
 * stays: "Green onion", "Sweet potato".
 */
export function shortNameFor(productName: string | null, suggested?: string | null): string | null {
  const given = suggested?.trim().replace(/\s+/g, " ").replace(/[.,;]+$/, "");
  const usable = given && given.length <= 32 && given.split(" ").length <= 4 && !namesTheFlavor(given, productName);
  if (usable) return finish(given.split(" "));
  return productName ? derive(productName) : null;
}

/** "Chicken" for chicken crackers: the full name ends in a kind of snack, the short one in some other food. */
function namesTheFlavor(given: string, productName: string | null): boolean {
  if (!productName || !KIND.test(mainPart(productName)) || KIND.test(given)) return false;
  // Brands that are names ("Doritos", "Oreos") count as junk food and pickles as pantry, so those stay.
  return ["produce", "protein", "dairy", "beverage"].includes(matchCategory(given.split(" ").pop()!) ?? "");
}

function finish(words: string[]): string {
  const name = [...words.slice(0, -1), byThePiece(words[words.length - 1])].join(" ");
  return capitalized(withoutKind(name));
}

/** The full name without sizes, notes in parentheses and what comes after a comma, a dash or "with". */
function mainPart(productName: string): string {
  const main = productName
    .replace(/\([^)]*\)/g, " ")
    .replace(/\bbone in\b/gi, "bone-in")
    .replace(/\b(?:reduced|low|non|full)[- ]?fat\b|\bextra virgin\b/gi, " ")
    .replace(/\b\d+(?:[.,/]\d+)?\s*(?:%|(?:fl\.?\s*)?(?:oz|lbs?|kg|g|ml|l|ct|count|pk|pack|gal|qt|pt)\b\.?)/gi, " ")
    .split(/\s*[,;|]\s*|\s+[-–]\s+|\s+(?:with|for|from|in(?=\s+(?:[\w-]+\s+){0,2}(?:oil|water|brine|syrup|juice|sauce)\b))\s+/i)
    .find((part) => /\p{L}/u.test(part));
  return (main ?? productName).trim();
}

function derive(productName: string): string | null {
  const all = mainPart(productName).split(/\s+/);
  if (!all[0]) return null;
  // "Bone-in" and "free-range" are filler when each half is.
  const told = all.filter((word) => !word.toLowerCase().split("-").every((w) => FILLER.has(w)));
  // The thing itself comes last in English: "Talavera Oaxaca cheese", "sea salt potato chips".
  const kept = told.length ? told : all;
  const words = kept.length > 3 ? kept.slice(-2) : kept;
  return finish(words.map((word, i) => (i && !/^[A-Z]{2,}$/.test(word) ? word.toLowerCase() : word)));
}
