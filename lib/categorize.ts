import { ItemCategory, NecessityLevel } from "@/lib/types";

interface Rule {
  category: ItemCategory;
  /** Words or phrases, matched as whole (possibly abbreviated) words. */
  terms: string[];
  /** Everyday staples: marks the item necessary. */
  staple?: boolean;
  /** Treats outside junk_food (sodas): marks the item non-necessary. */
  treat?: boolean;
}

const RULES: Rule[] = [
  // Not groceries: fees, deposits and ready-made food. Listed first so they win ties.
  {
    category: "other",
    terms: ["crv", "bottle deposit", "deposit", "bag fee", "bag charge", "kimbap", "gimbap", "sushi", "sandwich", "burrito", "bento", "onigiri"]
  },

  {
    category: "junk_food",
    terms: [
      "chips", "chip", "crisps", "tortilla chips", "doritos", "cheetos", "fritos", "lays", "pringles", "takis", "tostitos",
      "candy", "candy cane", "gummy", "gummies", "chocolate", "chocolate bar", "truffle", "lollipop", "marshmallow", "smore",
      "cookie", "oreo", "milano", "chips ahoy", "goldfish", "cheez it", "poptart", "pop tart", "snack", "snack mix",
      "popcorn", "pretzel", "cake", "cupcake", "donut", "doughnut", "brownie", "muffin", "pastry", "ice cream", "gelato",
      "protein bar", "candy bar", "granola bar", "bar", "barebells", "kit kat", "snickers", "skittles", "haribo",
      "twix", "reeses", "m and m", "puff", "chicken in a biskit", "jerky"
    ]
  },

  {
    category: "beverage",
    terms: [
      "coffee", "espresso", "cold brew", "tea", "matcha", "chai", "juice", "lemonade", "water", "sparkling water", "seltzer",
      "kombucha", "wine", "beer", "sake", "shiraz", "cabernet", "merlot", "pinot", "chardonnay", "sauvignon", "rose wine",
      "vodka", "whiskey", "tequila", "rum", "gin", "cider", "gatorade", "energy drink"
    ]
  },
  {
    category: "beverage",
    treat: true,
    terms: [
      "soda", "cola", "coke", "diet coke", "coca cola", "pepsi", "sprite", "fanta", "root beer", "dr pepper", "mountain dew",
      "ginger ale", "sunkist", "seven up", "soft drink", "barqs", "a and w"
    ]
  },

  {
    category: "household",
    terms: [
      "soap", "dish soap", "detergent", "wipes", "paper towel", "toilet paper", "tissue", "napkin", "trash bag", "garbage bag",
      "foil", "aluminum foil", "plastic wrap", "parchment", "container", "ziploc", "cleaner", "bleach", "sponge", "shampoo",
      "conditioner", "toothpaste", "toothbrush", "deodorant", "lotion", "battery", "lasagna pan", "baking pan", "foil pan", "light bulb"
    ]
  },
  { category: "household", staple: true, terms: ["toilet paper", "dish soap", "soap", "wipes"] },

  {
    category: "pantry",
    terms: [
      "flour", "corn flour", "cornmeal", "sugar", "brown sugar", "salt", "sea salt", "black pepper", "spice", "five spice",
      "chinese five spice", "cardamom", "clove", "cinnamon", "nutmeg", "cumin", "paprika", "turmeric", "bay leaf", "vanilla",
      "baking soda", "baking powder", "yeast", "cornstarch", "oil", "olive oil", "canola oil", "vinegar", "soy sauce",
      "sauce", "salsa", "ketchup", "mustard", "mayo", "mayonnaise", "honey", "syrup", "maple syrup", "jam", "preserves",
      "peanut butter", "noodle", "ramen", "udon", "soba", "spaghetti", "penne", "lasagna", "cereal", "oat", "oatmeal",
      "granola", "cracker", "crackers", "can", "canned", "soup", "broth", "stock", "bouillon", "tomato sauce", "tomato paste",
      "coconut milk", "nori", "seaweed", "wakame", "kombu", "miso", "mirin", "dashi", "kinako", "kuromitsu", "kosho",
      "mochi", "panko", "furikake", "raisin", "prune", "date", "cranberry", "dried", "almond", "cashew", "walnut", "peanut",
      "pecan", "pistachio", "pickle", "pickled", "kimchi", "bamboo shoot", "chocolate chip", "choc chip", "olive",
      "breadcrumb", "couscous", "quinoa", "pumpkin puree", "chickpea", "garbanzo", "lentil"
    ]
  },
  {
    category: "pantry",
    staple: true,
    terms: [
      "rice", "brown rice", "jasmine rice", "pasta", "elbow", "macaroni", "bean", "beans", "pinto", "black bean",
      "kidney bean", "tortilla", "corn tortilla", "bread", "lentil"
    ]
  },

  {
    category: "dairy",
    terms: [
      "butter", "cheese", "cream", "sour cream", "whipping cream", "half and half", "cream cheese", "yogurt", "greek yogurt",
      "kefir", "ghee", "parmesan", "parmigiano", "reggiano", "mozzarella", "cheddar", "provolone", "swiss", "gruyere",
      "brie", "feta", "ricotta", "mascarpone", "goat cheese", "goat log", "jack", "colby", "gouda", "havarti", "buttermilk"
    ]
  },
  { category: "dairy", staple: true, terms: ["milk"] },

  {
    category: "protein",
    terms: [
      "beef", "steak", "chuck", "roast", "short rib", "rib", "brisket", "ground beef", "pork", "bacon", "ham", "sausage",
      "salami", "pepperoni", "prosciutto", "andouille", "chorizo", "hot dog", "turkey", "lamb", "duck", "fish", "salmon",
      "tuna", "cod", "tilapia", "shrimp", "prawn", "crab", "lobster", "scallop", "clam", "mussel", "tempeh", "seitan",
      "thigh", "breast", "drumstick", "wing"
    ]
  },
  { category: "protein", staple: true, terms: ["chicken", "egg", "tofu"] },

  {
    category: "produce",
    terms: [
      "produce", "shallot", "scallion", "gai lan", "gailan", "choy sum", "yu choy", "green onion", "leek", "ginger", "ginger root", "tomato", "yam", "celery",
      "cucumber", "lettuce", "spinach", "kale", "chard", "cabbage", "bok choy", "broccoli", "cauliflower", "bell pepper",
      "jalapeno", "poblano", "serrano", "chili", "mushroom", "lobster mushroom", "chanterelle", "corn", "edamame", "squash",
      "zucchini", "eggplant", "radish", "beet", "turnip", "asparagus", "pea", "green beans", "green bean", "sprout",
      "avocado", "herb", "basil", "cilantro", "parsley", "oregano", "tarragon", "thyme", "rosemary", "mint", "dill",
      "chive", "sage", "lemongrass", "apple", "pear", "banana", "orange", "lemon", "lime", "nectarine", "peach", "plum",
      "grape", "berry", "strawberry", "blueberry", "raspberry", "blackberry", "mango", "pineapple", "melon", "watermelon",
      "cherry", "kiwi", "persimmon", "fig", "pomegranate", "grapefruit", "yuzu", "apricot", "salad mix"
    ]
  },
  { category: "produce", staple: true, terms: ["onion", "garlic", "potato", "carrot", "tomato", "lettuce"] }
];

/** Receipt shorthand that the general rules below cannot work out. */
const ABBREVIATIONS: Record<string, string> = { ckn: "chicken", chkn: "chicken", chix: "chicken" };

function singular(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("oes")) w = w.slice(0, -2);
  else if (w.length > 4 && /(ch|sh|x|ss)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  // "berries" and "berry", "cookies" and "cookie" all become the same word.
  return w.length > 4 && w.endsWith("ie") ? `${w.slice(0, -2)}y` : w;
}

/** Lowercase words in the singular, without numbers and punctuation. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map(singular);
}

/** First letter, then the consonants: "tortilla" -> "trtll", "tortl" -> "trtl". */
const skeleton = (word: string) => word[0] + word.slice(1).replace(/[aeiou]/g, "");

/** Whether every letter of `short` appears in `long`, in order. */
function isSubsequence(short: string, long: string): boolean {
  let i = 0;
  for (const ch of long) if (ch === short[i]) i++;
  return i === short.length;
}

/**
 * How well a receipt word stands for a vocabulary word: 3 the same word, 2 cut short (receipts cut names
 * at a fixed width: "MUSHROO"), 1 abbreviated by dropping vowels ("YGRT", "TORTL", "GLDFSH"). 0 no match.
 */
function wordScore(word: string, term: string, minPrefix: number): number {
  if ((ABBREVIATIONS[word] ?? word) === term) return 3;
  if (word.length >= minPrefix && term.startsWith(word)) return 2;
  const short = skeleton(word);
  if (short.length >= 3 && word.length < term.length && isSubsequence(word, term) && skeleton(term).startsWith(short)) {
    return 1;
  }
  return 0;
}

/** Score of a term starting at word `start`, or 0. The end of the name may cut a phrase short. */
function termScore(nameWords: string[], start: number, termWords: string[]): number {
  let score = 0;
  for (let j = 0; j < termWords.length; j++) {
    const i = start + j;
    if (i >= nameWords.length) return j >= 2 ? score : 0;
    const isLast = i === nameWords.length - 1;
    const s = wordScore(nameWords[i], termWords[j], isLast ? (j > 0 ? 1 : 3) : 4);
    if (!s) return 0;
    score += s;
  }
  return score;
}

interface Match {
  category: ItemCategory;
  score: number;
  staple: boolean;
  treat: boolean;
}

const COMPILED = RULES.flatMap((rule) => rule.terms.map((term) => ({ rule, words: words(term) })));

/** The best match: highest score, then the earliest rule (fees, then junk food, beverages, ...). */
function classify(name: string): Match | null {
  const nameWords = words(name);
  let best: Match | null = null;
  const matched: Match[] = [];
  for (const { rule, words: termWords } of COMPILED) {
    let score = 0;
    for (let start = 0; start < nameWords.length; start++) score = Math.max(score, termScore(nameWords, start, termWords));
    if (!score) continue;
    const match = { category: rule.category, score, staple: !!rule.staple, treat: !!rule.treat };
    matched.push(match);
    if (!best || score > best.score) best = match;
  }
  if (!best) return null;
  const winner = best.category;
  const same = matched.filter((m) => m.category === winner);
  return {
    category: winner,
    score: best.score,
    staple: same.some((m) => m.staple),
    treat: same.some((m) => m.treat && m.score === best!.score)
  };
}

export function inferCategory(name: string): ItemCategory {
  return matchCategory(name) ?? "other";
}

/** Like inferCategory, but null when no rule matched, which "other" can't tell apart from a bag fee. */
export function matchCategory(name: string): ItemCategory | null {
  return classify(name)?.category ?? null;
}

export function inferNecessity(name: string): NecessityLevel {
  const match = classify(name);
  if (!match) return "unknown";
  if (match.category === "junk_food" || match.treat) return "non_necessary";
  return match.staple ? "necessary" : "unknown";
}
