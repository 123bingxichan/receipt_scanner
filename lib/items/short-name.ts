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

function byThePiece(word: string): string {
  const lower = word.toLowerCase();
  for (const ending of ["s", "es"]) {
    if (lower.endsWith(ending) && BY_THE_PIECE.has(lower.slice(0, -ending.length))) return word.slice(0, -ending.length);
  }
  return word;
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The everyday name, from the lookup's suggestion when it is short enough to be one, otherwise derived from
 * the full name: "Natural Bone-In Chicken Thighs" -> "Chicken thigh". Null when there is nothing to go on.
 */
export function shortNameFor(productName: string | null, suggested?: string | null): string | null {
  const given = suggested?.trim().replace(/\s+/g, " ").replace(/[.,;]+$/, "");
  if (given && given.length <= 32 && given.split(" ").length <= 4) return finish(given.split(" "));
  return productName ? derive(productName) : null;
}

function finish(words: string[]): string {
  return capitalized([...words.slice(0, -1), byThePiece(words[words.length - 1])].join(" "));
}

function derive(productName: string): string | null {
  const main = productName
    .replace(/\([^)]*\)/g, " ")
    .replace(/\bbone in\b/gi, "bone-in")
    .replace(/\b(?:reduced|low|non|full)[- ]?fat\b|\bextra virgin\b/gi, " ")
    .replace(/\b\d+(?:[.,/]\d+)?\s*(?:%|(?:fl\.?\s*)?(?:oz|lbs?|kg|g|ml|l|ct|count|pk|pack|gal|qt|pt)\b\.?)/gi, " ")
    .split(/\s*[,;|]\s*|\s+[-–]\s+|\s+(?:with|in|for|from)\s+/i)
    .find((part) => /\p{L}/u.test(part));
  const all = (main ?? productName).trim().split(/\s+/);
  if (!all[0]) return null;
  // "Bone-in" and "free-range" are filler when each half is.
  const told = all.filter((word) => !word.toLowerCase().split("-").every((w) => FILLER.has(w)));
  // The thing itself comes last in English: "Talavera Oaxaca cheese", "sea salt potato chips".
  const kept = told.length ? told : all;
  const words = kept.length > 3 ? kept.slice(-2) : kept;
  return finish(words.map((word, i) => (i && !/^[A-Z]{2,}$/.test(word) ? word.toLowerCase() : word)));
}
