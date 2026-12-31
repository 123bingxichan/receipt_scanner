import type { ItemCategory } from "@/lib/types";

/**
 * Invented receipts for judging the learned categories, one line per item: `RECEIPT TEXT | price | category`.
 * Each set has its own shopper, whose habits differ from what the lookup tends to answer. The habits and labels were
 * written before the lookup was asked about any line. Repeats and small misreadings are deliberate: people rebuy things.
 */
export interface InventedReceipt {
  store: string;
  items: Array<{ text: string; totalCents: number; category: ItemCategory }>;
}

function receipt(store: string, lines: string): InventedReceipt {
  return {
    store,
    items: lines
      .trim()
      .split("\n")
      .map((line) => {
        const [text, price, category] = line.split("|").map((part) => part.trim());
        return { text, totalCents: Math.round(Number(price) * 100), category: category as ItemCategory };
      })
  };
}

/**
 * For choosing the model's settings. This shopper files crackers, pretzels and popcorn under pantry, protein bars and
 * powder under protein, eggs and ice cream under dairy, dips under produce, and medicine and pet food under household.
 */
export const TUNING: InventedReceipt[] = [
  receipt(
    "Safeway",
    `
    SIG 2% MILK GAL | 4.99 | dairy
    LUC LRG EGGS 18CT | 6.49 | dairy
    ORG GALA APPLES | 3.87 | produce
    RITZ CRKRS ORIG | 4.29 | pantry
    ROLD GLD PRTZL TWST | 3.49 | pantry
    DREYERS VAN BN ICRM | 5.99 | dairy
    SIG SPAG MARINARA | 2.99 | pantry
    BNLS SKNLS CHKN BRST | 11.42 | protein
    TIDE PODS 42CT | 13.99 | household
    PEPSI ZERO 12PK | 8.99 | beverage
    CRV 12PK | 0.60 | other
    `
  ),
  receipt(
    "Trader Joe's",
    `
    HUMMUS ROASTED GARLIC | 3.99 | produce
    PITA CHIPS SEA SALT | 2.99 | junk_food
    POPCORN HERB & SPICE | 2.49 | pantry
    RXBAR CHOC SEA SALT | 2.29 | protein
    AVOCADOS 4CT BAG | 4.49 | produce
    MANDARIN CHICKEN FRZN | 5.49 | other
    BANANA EACH | 0.23 | produce
    BANANA EACH | 0.23 | produce
    UNEXPECTED CHEDDAR | 4.49 | dairy
    SPARKLING WATER LIME | 3.99 | beverage
    `
  ),
  receipt(
    "Costco",
    `
    KS ORG EGGS 24CT | 8.49 | dairy
    KS WHEY PROT VAN | 54.99 | protein
    KS ALMONDS 3LB | 13.99 | pantry
    ROTIS CHICKEN | 4.99 | other
    KS BATH TISSUE | 24.99 | household
    KIRKLAND EVOO 2L | 19.99 | pantry
    ADVIL LIQGELS | 18.99 | household
    PURINA CAT CHOW | 22.49 | household
    ATL SALMON FLT | 31.76 | protein
    STRAWBERRIES 2LB | 7.99 | produce
    `
  ),
  receipt(
    "Safeway",
    `
    SIG 2% M1LK GAL | 4.99 | dairy
    ORG FUJI APPLES | 4.12 | produce
    WHEAT THINS RF | 4.29 | pantry
    SKNYPOP ORIG | 3.99 | pantry
    BEN JERRY HLF BKD | 6.29 | dairy
    SABRA CLSC HUMMUS | 4.49 | produce
    BARILLA ROTINI | 1.99 | pantry
    GRND BEEF 80/20 | 7.63 | protein
    PEPSI ZERO 12PK | 8.99 | beverage
    CRV 12PK | 0.60 | other
    DAWN ULTRA DISH | 3.79 | household
    `
  ),
  receipt(
    "Ranch 99",
    `
    NAPA CABBAGE | 3.12 | produce
    LGE FIRM TOFU | 2.29 | protein
    KOKUHO ROSE RICE | 15.99 | pantry
    LKK OYSTER SAUCE | 4.59 | pantry
    SHRMP CHIPS | 2.19 | junk_food
    PORK BELLY SLICED | 12.88 | protein
    GREEN TEA BTL UNSWT | 2.49 | beverage
    FRZN SHUMAI PORK | 6.99 | other
    ENOKI MUSHRM | 1.59 | produce
    BABY BOK CHOY | 2.35 | produce
    SALTED DUCK EGG | 5.29 | dairy
    `
  ),
  receipt(
    "Trader Joe's",
    `
    GUACAMOLE ORGANIC | 4.29 | produce
    CRACKERS MULTIGRAIN | 2.99 | pantry
    PRETZELS PB FILLED | 3.99 | pantry
    CLIF BUILDER MINT | 1.99 | protein
    BANANA EACH | 0.23 | produce
    EGGS CAGE FREE LARGE DZ | 3.99 | dairy
    GNOCCHI CAULIFLOWER | 2.99 | pantry
    ICE CREAM COFFEE BLAST | 3.99 | dairy
    SPINACH ORGANIC BABY | 2.49 | produce
    DARK CHOC PB CUPS | 4.99 | junk_food
    CAT FOOD TUNA CAN | 0.99 | household
    `
  ),
  receipt(
    "Safeway",
    `
    LUC LRG EGGS 18CT | 6.49 | dairy
    ORG GALA APPLE5 | 3.55 | produce
    TRISCUIT ORIG | 4.29 | pantry
    ACT II BTR POPCORN | 2.99 | pantry
    QUEST BAR CKIE DGH | 2.79 | protein
    TOSTITOS SCOOPS | 5.49 | junk_food
    LUC SOUR CREAM | 2.49 | dairy
    TYLENOL EX STR | 9.99 | household
    BNLS SKNLS CHKN BRST | 9.87 | protein
    SIG WHT BREAD | 2.49 | pantry
    ROMA TOMATOES | 2.21 | produce
    `
  ),
  receipt(
    "Costco",
    `
    KS ORG EGGS 24CT | 8.49 | dairy
    KS PROT BAR 20CT | 19.99 | protein
    SNACK FACT PRTZL CRSP | 7.99 | pantry
    GRK YOGURT FAGE 48 | 6.79 | dairy
    BLUEBERRIES 18OZ | 6.99 | produce
    PURINA CAT CHOW | 22.49 | household
    KS PAPER TOWEL | 21.99 | household
    TRI TIP CHOICE | 38.12 | protein
    HAAGEN DAZS VRTY | 14.99 | dairy
    LA CROIX 24PK | 9.99 | beverage
    CA REDEMPTION VAL | 1.20 | other
    `
  ),
  receipt(
    "Safeway",
    `
    CHEEZIT WHT CHDR | 4.79 | pantry
    SNYDERS PRTZL RODS | 3.99 | pantry
    SIG 2% MILK GAL | 4.99 | dairy
    WHOLLY GUAC CLSC | 5.49 | produce
    PREMIER PROT SHK CHOC | 9.99 | protein
    MOTTS APPLE JUICE | 3.99 | beverage
    CLOROX WIPES | 5.49 | household
    TILLAMOOK MUDSLIDE | 6.49 | dairy
    RUSSET POTATOES 5LB | 4.99 | produce
    M&M PEANUT SHR SZ | 2.79 | junk_food
    PEPSI ZERO 12PK | 8.99 | beverage
    CRV 12PK | 0.60 | other
    `
  ),
  receipt(
    "Ranch 99",
    `
    LGE FIRM TOFU | 2.29 | protein
    CHINESE EGGPLANT | 2.87 | produce
    QUAIL EGGS | 3.49 | dairy
    INDOMIE MI GORENG 5P | 3.99 | pantry
    RICE CRACKERS SEAWD | 3.29 | pantry
    CHILI CRISP LGM | 4.29 | pantry
    GROUND PORK | 5.92 | protein
    BABY BOK CH0Y | 2.18 | produce
    MANGO ICE BARS | 5.99 | dairy
    POCKY STRAWBERRY | 1.99 | junk_food
    `
  ),
  receipt(
    "Trader Joe's",
    `
    EGGS CAGE FREE LARGE DZ | 3.99 | dairy
    HUMMUS ROASTED GARL1C | 3.99 | produce
    TZATZIKI DIP | 3.49 | produce
    CRACKERS ROSEMARY RAISIN | 3.99 | pantry
    BANANA EACH | 0.23 | produce
    RXBAR BLUEBERRY | 2.29 | protein
    KETTLE CORN | 2.29 | pantry
    BURGER BUNS BRIOCHE | 3.99 | pantry
    TURKEY GROUND 93/7 | 5.99 | protein
    CHARDONNAY RESERVE | 7.99 | beverage
    `
  ),
  receipt(
    "Safeway",
    `
    ORG FUJI APPLES | 4.40 | produce
    RITZ CRKRS WHL WHT | 4.29 | pantry
    LUC LRG EGG5 18CT | 6.49 | dairy
    SMARTFOOD WHT CHDR | 4.49 | pantry
    CLIF BAR CRNCH PB | 1.89 | protein
    ZYRTEC 30CT | 21.99 | household
    TEMPTATIONS CAT TRT | 3.49 | household
    BNLS SKNLS CHKN THGH | 8.91 | protein
    BREYERS CHOC | 5.49 | dairy
    SIG GRND CUMIN | 3.29 | pantry
    BROCCOLI CROWNS | 2.76 | produce
    `
  )
];

/**
 * For reporting only: never used to choose a setting. This shopper files coffee and tea under pantry, plant milks under
 * beverage, granola bars under pantry, pickles and kimchi under produce, frozen meals and pet food under other,
 * rotisserie chicken under protein and flowers under household.
 */
export const REPORTING: InventedReceipt[] = [
  receipt(
    "Lucky",
    `
    OATLY OAT MLK ORIG | 5.29 | beverage
    PEETS MJR DICK GRND | 11.99 | pantry
    DIGIORNO PEP PIZZA | 7.99 | other
    RED SEEDLESS GRAPES | 5.12 | produce
    NV CRNCHY OAT HNY | 4.49 | pantry
    FOSTER FRM DRMSTX | 6.23 | protein
    KRAFT SHRP CHDR SHRD | 4.29 | dairy
    LAYS CLASSIC PTY SZ | 5.99 | junk_food
    CLAUSSEN KOSH SPEARS | 4.99 | produce
    BOUNTY 2PK | 6.99 | household
    BAG CHARGE | 0.10 | other
    `
  ),
  receipt(
    "Whole Foods",
    `
    365 ALMND MLK UNSW | 2.99 | beverage
    RTSSRE CHKN PLAIN | 9.99 | protein
    MIXED BOUQUET | 14.99 | household
    OG HASS AVOCADO | 1.99 | produce
    365 EARL GREY TEA | 3.99 | pantry
    SIETE TORTILLA CHIP | 5.79 | junk_food
    VITAL FARMS EGGS DZ | 8.99 | protein
    OG BABY ARUGULA | 3.49 | produce
    DAVES KILLER 21 GRN | 6.99 | pantry
    SPINDRFT GRAPEFRUIT | 6.49 | beverage
    `
  ),
  receipt(
    "H Mart",
    `
    JONGGA KIMCHI 1KG | 13.99 | produce
    BIBIGO MANDU PORK | 10.99 | other
    SHIN RAMYUN 5PK | 6.49 | pantry
    PORK SHOULDER BNLS | 9.45 | protein
    KOREAN RADISH | 2.89 | produce
    CJ GOCHUJANG | 7.49 | pantry
    BARLEY TEA BAG 30P | 4.99 | pantry
    PEPERO ALMOND | 2.29 | junk_food
    SOFT TOFU TUBE | 1.99 | protein
    FROZEN KIMBAP TUNA | 5.99 | other
    `
  ),
  receipt(
    "Lucky",
    `
    OATLY OAT MLK 0RIG | 5.29 | beverage
    PEETS FRNCH RST GRND | 11.99 | pantry
    STOUFFERS LASAGNA | 5.49 | other
    KASHI CHEWY GRANOLA | 4.79 | pantry
    RED SEEDLESS GRAPES | 4.77 | produce
    KRAFT SHRP CHDR SHRD | 4.29 | dairy
    GLAD TRASH BAGS 13G | 9.49 | household
    FRISKIES PATE 12CT | 9.99 | other
    FOSTER FRM THIGHS | 7.10 | protein
    COKE MEX GLASS | 2.29 | beverage
    BOTTLE DEP | 0.05 | other
    `
  ),
  receipt(
    "Whole Foods",
    `
    CALIFIA ALMD MILK | 4.99 | beverage
    BUBBIES DILL PICKLE | 8.49 | produce
    365 COLD BREW GRNDS | 9.99 | pantry
    AMYS BURRITO BEAN | 3.99 | other
    KIND BAR DK CHOC NUT | 1.99 | pantry
    OG HASS AVOCADO | 1.99 | produce
    SOCKEYE SALMON FLT | 18.43 | protein
    TULIPS BUNCH | 9.99 | household
    365 CHKPEAS | 1.29 | pantry
    SIGGIS SKYR VANILLA | 1.99 | dairy
    TONYS CHOC CARML | 5.99 | junk_food
    `
  ),
  receipt(
    "Target",
    `
    GG SPARKLING CHERRY | 3.59 | beverage
    MF DISH SOAP LEMON | 3.99 | household
    BLUE BUFF DOG FOOD | 28.99 | other
    GG WHOLE MILK HG | 2.89 | dairy
    TBELL MILD SAUCE | 1.99 | pantry
    SBUX VERONA KCUP | 12.49 | pantry
    EGGO HMSTYLE WAFFLE | 3.79 | other
    CHIPS AHOY FAM | 4.99 | junk_food
    COTTON SWABS 500 | 2.99 | household
    GG FRZ STRAWBERRY | 3.99 | produce
    `
  ),
  receipt(
    "H Mart",
    `
    JONGGA KIMCHl 1KG | 13.99 | produce
    PICKLED DAIKON YLW | 3.99 | produce
    BIBIGO MANDU CHKN | 10.99 | other
    MAXIM MOCHA GOLD 100 | 17.99 | pantry
    SOY MILK VEGEMIL | 6.99 | beverage
    BEEF BULGOGI SLICED | 15.62 | protein
    PERILLA LEAVES | 2.49 | produce
    SEASONED SEAWEED 12P | 6.99 | pantry
    HONEY BUTTER CHIP | 3.49 | junk_food
    SHIN RAMYUN 5PK | 6.49 | pantry
    `
  ),
  receipt(
    "Lucky",
    `
    SILK SOYMILK VAN | 4.79 | beverage
    MT OLIVE BRD BUTR | 3.99 | produce
    NV CRNCHY PNT BTR | 4.49 | pantry
    HOT POCKETS HAM CHS | 3.49 | other
    FOLGERS CLSC RST | 12.99 | pantry
    LAYS BBQ PTY SZ | 5.99 | junk_food
    CUTIES 3LB | 5.99 | produce
    FOSTER FRM DRMSTX | 5.88 | protein
    FRISKIES PATE 12CT | 9.99 | other
    YOPLAIT STRWBRY | 0.89 | dairy
    BAG CHARGE | 0.10 | other
    `
  ),
  receipt(
    "Whole Foods",
    `
    365 ALMND MLK UN5W | 2.99 | beverage
    RTSSRE CHKN LEMON | 9.99 | protein
    SUNFLOWER BOUQUET | 12.99 | household
    MIGHTY LEAF CHAMOMLE | 6.99 | pantry
    365 FRZN PIZZA MARG | 5.99 | other
    OG HASS AVOCAD0 | 1.99 | produce
    CLEVELAND KRAUT | 7.99 | produce
    OG RED BELL PEPPER | 2.49 | produce
    SPINDRFT GRAPEFRUIT | 6.49 | beverage
    CABOT BUTTER SLTD | 5.49 | dairy
    LUNDBERG JASMN RICE | 6.79 | pantry
    `
  ),
  receipt(
    "Target",
    `
    CHOBANI OATMILK | 4.29 | beverage
    KODIAK CHEWY BARS | 4.99 | pantry
    BLUE BUFF CAT FOOD | 16.99 | other
    SBUX PIKE PLACE GRND | 11.99 | pantry
    TOTINOS PIZZA ROLLS | 5.49 | other
    GG WHOLE MILK HG | 2.89 | dairy
    SWISS MISS COCOA | 3.29 | beverage
    MF ALL PURP CLEANER | 4.29 | household
    GG BACON THICK CUT | 6.99 | protein
    SOUR PATCH KIDS | 2.99 | junk_food
    `
  ),
  receipt(
    "Lucky",
    `
    OATLY 0AT MLK ORIG | 5.29 | beverage
    PEETS MJR DICK GRND | 11.99 | pantry
    VLASIC DILL CHIPS | 3.79 | produce
    LEAN CSN MAC CHS | 3.29 | other
    QUAKER CHEWY CHC CHP | 3.99 | pantry
    RED SEEDLESS GRAPES | 5.31 | produce
    CAMPBELLS CHKN NDL | 1.99 | pantry
    BOUNTY 2PK | 6.99 | household
    OREO DBL STUF | 4.99 | junk_food
    PEDIGREE DENTASTIX | 6.99 | other
    BAG CHARGE | 0.10 | other
    `
  ),
  receipt(
    "H Mart",
    `
    BIBIGO MANDU P0RK | 10.99 | other
    CUCUMBER KIMCHI | 6.99 | produce
    CORN SILK TEA 20P | 4.49 | pantry
    SOY MILK BLACK BEAN | 5.99 | beverage
    NAPA CABBAGE BOX | 9.99 | produce
    MACKEREL FILLET SLT | 8.99 | protein
    CHOCO PIE 12P | 5.49 | junk_food
    FISH CAKE SHEET FRZN | 4.99 | protein
    KOREAN PEAR 3CT | 7.99 | produce
    CJ DOENJANG | 6.49 | pantry
    `
  )
];
