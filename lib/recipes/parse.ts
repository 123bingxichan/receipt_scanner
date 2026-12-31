/**
 * Read recipe ingredient lines ("1 ¼ cups (155 g) all-purpose flour", "2 large eggs", or CSV rows like
 * "sugar, 200 g") into a name, an amount and, where possible, a weight in grams.
 */

export type Unit =
  | "g" | "kg" | "oz" | "lb"
  | "ml" | "l" | "tsp" | "tbsp" | "cup" | "floz"
  | "pinch" | "dash" | "clove" | "stick" | "can" | "bunch" | "slice" | "package" | "each";

export interface RecipeLine {
  /** The line as written. */
  raw: string;
  /** What the ingredient is, without amounts or preparation notes: "unsalted butter". */
  name: string;
  quantity: number | null;
  unit: Unit | null;
  /** Weight the recipe uses, in grams, when the line says it or it can be worked out. */
  grams: number | null;
  /** "recipe" when the line gave a weight, "converted" when worked out from a volume or count. */
  gramsFrom: "recipe" | "converted" | null;
  /** "for dusting", "optional", "to taste": shown, but left out of the total. */
  optional: boolean;
}

const FRACTIONS: Record<string, string> = {
  "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5",
  "⅘": "4/5", "⅙": "1/6", "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8"
};

const UNIT_WORDS: Array<[RegExp, Unit]> = [
  [/^(?:fl\.?\s*oz\.?|fluid\s+ounces?)/i, "floz"],
  [/^(?:[Tt]ablespoons?|TABLESPOONS?|[Tt]bsps?\.?|TBSP|[Tt]bls?\.?|[Tt]bs\.?|T\b\.?)/, "tbsp"],
  [/^(?:[Tt]easpoons?|TEASPOONS?|[Tt]sps?\.?|TSP|t\b\.?)/, "tsp"],
  [/^(?:cups?|c\b\.?)/i, "cup"],
  [/^(?:kilograms?|kgs?\b)/i, "kg"],
  [/^(?:grams?|g\b|gr\b)/i, "g"],
  [/^(?:ounces?|oz\b\.?)/i, "oz"],
  [/^(?:pounds?|lbs?\b\.?)/i, "lb"],
  [/^(?:milliliters?|millilitres?|ml\b)/i, "ml"],
  [/^(?:liters?|litres?|l\b)/i, "l"],
  [/^(?:pinch(?:es)?)/i, "pinch"],
  [/^(?:dash(?:es)?)/i, "dash"],
  [/^(?:cloves?)/i, "clove"],
  [/^(?:sticks?)/i, "stick"],
  [/^(?:cans?|tins?|jars?)/i, "can"],
  [/^(?:bunch(?:es)?)/i, "bunch"],
  [/^(?:slices?)/i, "slice"],
  [/^(?:packages?|pkgs?\.?|packets?|bags?|boxes?|box)/i, "package"]
];

const ML_PER: Partial<Record<Unit, number>> = { ml: 1, l: 1000, tsp: 4.929, tbsp: 14.787, cup: 236.59, floz: 29.574 };
const GRAMS_PER: Partial<Record<Unit, number>> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };

/** Grams per millilitre, most specific first. Unlisted ingredients are treated like water. */
const DENSITY: Array<[RegExp, number]> = [
  [/powdered sugar|confectioners|icing sugar/, 0.51],
  [/brown sugar/, 0.93],
  [/almond flour|almond meal/, 0.41],
  [/cornstarch|corn starch/, 0.53],
  [/flour/, 0.53],
  [/sugar/, 0.85],
  [/cocoa/, 0.42],
  [/butter(?!milk)|shortening|lard/, 0.96],
  [/peanut butter|nut butter/, 1.07],
  [/oil/, 0.92],
  [/honey|maple syrup|syrup|molasses|agave/, 1.38],
  [/kosher salt/, 0.6],
  [/salt/, 1.22],
  [/baking soda/, 1.22],
  [/baking powder/, 0.81],
  [/extract|vanilla/, 0.88],
  [/yeast/, 0.6],
  [/rolled oats|oats/, 0.38],
  [/rice/, 0.8],
  [/chocolate chips|chips/, 0.71],
  [/almonds|walnuts|pecans|nuts|seeds/, 0.55],
  [/grated|shredded|parmesan/, 0.42],
  [/yogurt|sour cream|mayonnaise|mayo/, 1.03],
  [/cinnamon|cumin|paprika|ground|powder|spice|pepper|nutmeg|ginger/, 0.53],
  [/milk|cream|water|juice|stock|broth|vinegar|wine|sauce/, 1.0]
];

/** Weight of one, in grams, for things counted rather than measured. */
const EACH_GRAMS: Array<[RegExp, number]> = [
  [/egg yolk/, 18],
  [/egg white/, 33],
  [/egg/, 50],
  [/garlic head|head of garlic|bulb/, 50],
  [/garlic|clove/, 5],
  [/lemon/, 100],
  [/lime/, 67],
  [/orange/, 140],
  [/shallot/, 40],
  [/onion/, 150],
  [/potato/, 200],
  [/carrot/, 60],
  [/tomato/, 120],
  [/apple|pear/, 180],
  [/banana/, 120],
  [/avocado/, 150],
  [/bell pepper/, 150],
  [/jalape/, 14],
  [/tortilla/, 30],
  [/chicken breast/, 250],
  [/chicken thigh/, 120]
];

const SIZE_FACTOR: Record<string, number> = { small: 0.8, medium: 1, large: 1, "extra large": 1.15, "extra-large": 1.15, jumbo: 1.3 };

const OPTIONAL = /\boptional\b|\bfor (?:dusting|garnish|serving|greasing|the pan)\b|\bto taste\b|\bas needed\b/i;
const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+)`;

function toNumber(text: string): number {
  const parts = text.trim().split(/\s+/);
  return parts.reduce((sum, part) => {
    const [a, b] = part.split("/");
    return sum + (b ? Number(a) / Number(b) : Number(a));
  }, 0);
}

function normalize(line: string): string {
  let s = line.replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (f) => ` ${FRACTIONS[f]}`);
  s = s.replace(/(\d)\s+(\d+\/\d+)/g, "$1 $2").replace(/\u2044/g, "/");
  return s.replace(/^[\s\-*•▢□☐✓]+/, "").replace(/\s+/g, " ").trim();
}

function readUnit(text: string): [Unit | null, string] {
  for (const [pattern, unit] of UNIT_WORDS) {
    const m = text.match(pattern);
    if (m) return [unit, text.slice(m[0].length).trim()];
  }
  return [null, text];
}

/** A weight written in parentheses, e.g. "(141 g)" or "(15 oz)", in grams. Not fluid ounces. */
function weightInParentheses(text: string): number | null {
  for (const group of text.match(/\(([^)]*)\)/g) ?? []) {
    const m = group.match(new RegExp(`(${NUMBER})\\s*(kg|g|grams?|oz|ounces?|lbs?|pounds?)\\b(?!\\s*fl)`, "i"));
    if (m && !/fl\.?\s*oz/i.test(group)) {
      const [unit] = readUnit(m[2]);
      if (unit && GRAMS_PER[unit]) return toNumber(m[1]) * GRAMS_PER[unit]!;
    }
  }
  return null;
}

function cleanName(text: string): string {
  return text
    .replace(/\([^)]*\)/g, " ")
    .split(/,|;|\s-\s/)[0]
    .replace(/^(?:of|x)\s+/i, "")
    .replace(/\bfor (?:dusting|garnish|serving|greasing|the pan)\b.*$/i, "")
    .replace(/\b(?:divided|plus more|or more|optional|to taste|at room temperature|room temperature)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Weight in grams for an amount of a named ingredient, or null when it can't be worked out. */
export function toGrams(name: string, quantity: number | null, unit: Unit | null): number | null {
  if (quantity === null) return null;
  const n = name.toLowerCase();
  if (unit && GRAMS_PER[unit]) return quantity * GRAMS_PER[unit]!;
  if (unit && ML_PER[unit]) {
    const density = DENSITY.find(([pattern]) => pattern.test(n))?.[1] ?? 1;
    return quantity * ML_PER[unit]! * density;
  }
  if (unit === "pinch") return quantity * 0.36;
  if (unit === "dash") return quantity * 0.6;
  if (unit === "stick" && /butter/.test(n)) return quantity * 113;
  if (unit === "clove") return quantity * 5;
  if (unit === null || unit === "each") {
    const each = EACH_GRAMS.find(([pattern]) => pattern.test(n))?.[1];
    if (!each) return null;
    const size = Object.keys(SIZE_FACTOR).find((s) => n.includes(s));
    return quantity * each * (size ? SIZE_FACTOR[size] : 1);
  }
  return null;
}

/** Parse one line; null for blank lines and headings such as "For the glaze:". */
export function parseIngredientLine(rawLine: string): RecipeLine | null {
  const raw = rawLine.trim();
  const line = normalize(raw);
  if (!/[a-z]/i.test(line) || /:$/.test(line) || /^ingredients?$/i.test(line)) return null;
  const optional = OPTIONAL.test(line);

  let name: string;
  let quantity: number | null = null;
  let unit: Unit | null = null;
  let rest: string;

  // CSV rows: "sugar, 200 g" or "sugar,200,g" (name first, then an amount).
  const csv = line.match(new RegExp(`^([^,\\d][^,]*?)\\s*,\\s*(${NUMBER})\\s*,?\\s*([a-z. ]*)\\s*$`, "i"));
  if (csv) {
    quantity = toNumber(csv[2]);
    [unit] = readUnit(csv[3].trim());
    if (!unit && /^(?:each|ea|count|ct|pcs?|pieces?)$/i.test(csv[3].trim())) unit = "each";
    name = cleanName(csv[1]);
    rest = "";
  } else {
    const lead = line.match(new RegExp(`^(${NUMBER})(?:\\s*(?:-|–|to)\\s*(${NUMBER}))?\\s*`));
    rest = line;
    if (lead) {
      const low = toNumber(lead[1]);
      quantity = lead[2] ? (low + toNumber(lead[2])) / 2 : low;
      rest = line.slice(lead[0].length);
    }
    // "1 (15 oz) can beans": the parenthetical can come before the unit.
    const afterParen = rest.replace(/^\([^)]*\)\s*/, "");
    [unit, rest] = readUnit(afterParen);
    if (!unit) rest = afterParen;
    name = cleanName(rest);
    if (quantity !== null && !unit) unit = "each";
  }

  if (!name) return null;
  const sizeWord = (raw.match(/\b(extra[- ]large|large|medium|small|jumbo)\b/i)?.[1] ?? "").toLowerCase();
  const nameForWeight = sizeWord && !name.includes(sizeWord) ? `${sizeWord} ${name}` : name;

  const parenGrams = weightInParentheses(line);
  let grams: number | null = null;
  let gramsFrom: RecipeLine["gramsFrom"] = null;
  if (parenGrams !== null) {
    // "(15 oz) can" is the size of one can; "(141 g)" after cups is the total.
    grams = unit === "can" || unit === "package" ? parenGrams * (quantity ?? 1) : parenGrams;
    gramsFrom = "recipe";
  } else {
    grams = toGrams(nameForWeight, quantity, unit);
    gramsFrom = grams === null ? null : unit && GRAMS_PER[unit] ? "recipe" : "converted";
  }

  return {
    raw,
    name,
    quantity,
    unit,
    grams: grams === null ? null : Math.round(grams * 10) / 10,
    gramsFrom,
    optional
  };
}

export function parseIngredients(text: string): RecipeLine[] {
  const lines = text.split(/\r?\n/);
  // A CSV header such as "item,weight" has no numbers; drop it.
  if (lines[0] && /,/.test(lines[0]) && !/\d/.test(lines[0])) lines.shift();
  return lines.map(parseIngredientLine).filter((l): l is RecipeLine => l !== null);
}
