import type { ItemCategory } from "@/lib/types";

/**
 * Roughly how many days something keeps at home after you buy it, stored the usual way (fridge for meat,
 * dairy and most produce; cupboard for dry goods). Used to guess when food has probably gone off or been
 * eaten. The first matching rule wins, so specific words come before general ones.
 */
const RULES: Array<[RegExp, number]> = [
  [/\bfrozen\b/, 120],
  [/\b(?:spices?|seasoning|black pepper|peppercorns?|pepper flakes|chili powder|cayenne|paprika|cumin|cinnamon|oregano|cardamom|turmeric|nutmeg|cloves|garlic powder|onion powder|bay leaves)\b/, 365],
  [/\b(?:canned|cans?|dried|condensed milk|evaporated milk|powdered milk)\b/, 365],
  [/\b(?:peanut|almond|cashew|nut) butter\b/, 180],
  [/\b(?:oat|almond|soy|coconut|rice) milk\b/, 10],
  [/\b(?:ground|mince)\b.*\b(?:beef|pork|turkey|chicken|lamb)\b|\b(?:fish|salmon|cod|tilapia|shrimp|seafood)\b/, 2],
  [/\b(?:chicken|turkey|duck)\b/, 3],
  [/\b(?:beef|pork|lamb|steak|chuck|roast|brisket|ribs?|chops?)\b/, 4],
  [/\b(?:bacon|ham|sausage|salami|deli|hot dogs?)\b/, 10],
  [/\btofu\b/, 7],
  [/\beggs?\b/, 28],
  [/\bbutter\b/, 60],
  [/\b(?:parmesan|parmigiano|pecorino|cheddar|gouda|swiss|aged)\b/, 42],
  [/\b(?:cheese|oaxaca|mozzarella|feta|queso|cotija)\b/, 21],
  [/\b(?:milk|cream|half and half)\b/, 7],
  [/\b(?:yogurt|sour cream|kefir)\b/, 14],
  [/\b(?:tortillas?|tortl)\b/, 14],
  [/\b(?:bread|buns?|bagels?|rolls?|baguette|pita)\b/, 6],
  [/\b(?:cilantro|parsley|basil|mint|dill|herbs?|scallions?|green onions?|lettuce|spinach|arugula|greens|kale|berries|strawberr\w*|raspberr\w*|blueberr\w*|mushrooms?|sprouts?)\b/, 5],
  [/\b(?:bananas?|avocados?|tomatoes|tomato|peaches|plums|grapes|zucchini|bell peppers?|cucumbers?|broccoli|cauliflower|green beans)\b/, 7],
  [/\b(?:apples?|oranges?|lemons?|limes?|citrus|carrots?|cabbage|celery|beets?|jalapenos?|chiles?|peppers?)\b/, 21],
  [/\b(?:onions?|shallots?|garlic|potatoes|potato|sweet potatoes|yams?|squash|ginger)\b/, 30],
  [/\b(?:juice|kombucha)\b/, 10],
  [/\b(?:hummus|salsa|dip|guacamole|pesto|fresh pasta)\b/, 7],
  [/\b(?:flour|sugar|salt|rice|pasta|noodles?|spaghetti|oats|beans|lentils|vanilla|extract|baking|yeast|honey|syrup|oil|vinegar|sauce|cereal|coffee|tea|nuts?|almonds|peanuts?)\b/, 365]
];

const BY_CATEGORY: Record<ItemCategory, number> = {
  produce: 7,
  protein: 4,
  dairy: 14,
  pantry: 180,
  beverage: 90,
  junk_food: 60,
  household: 365,
  other: 14
};

export function keepsDays(name: string, category: ItemCategory): number {
  const text = name.toLowerCase();
  for (const [pattern, days] of RULES) if (pattern.test(text)) return days;
  return BY_CATEGORY[category] ?? 14;
}
