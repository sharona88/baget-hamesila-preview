/** Menu, recipes and inventory catalog. Recipe quantities and unit costs are DEMO estimates until the business replaces them. */

export const TENANT_SLUG = "baget-hamesila";
export const BUSINESS = {
  name: "באגט המסילה",
  address: "בית לחם 34, ירושלים",
  phone: "0528853131",
  phoneDisplay: "052-885-3131",
  hours: "ראשון–חמישי 9:00–22:00",
  closed: "סגור בשישי ובשבת",
  whatsapp: "972528853131"
};

export const VEGETABLES = ["עגבניה", "חמוצים", "מלפפון ירוק", "שיפקה"];
export const SAUCES = ["חרדל", "קטשופ", "מיונז שום", "ברבקיו"];

export const PRODUCTS = [
  { id: "omelette", kind: "baguette", name: "באגט חביתה", priceAgorot: 4200, custom: true },
  { id: "shakshuka", kind: "baguette", name: "באגט שקשוקה", priceAgorot: 4200, custom: true },
  { id: "chicken", kind: "baguette", name: "באגט מרינדה עוף", priceAgorot: 4200, custom: true },
  { id: "schnitzel", kind: "baguette", name: "באגט שניצל", priceAgorot: 4500, custom: true },
  { id: "chicken-sausage", kind: "baguette", name: "באגט נקנקיות עוף", priceAgorot: 4200, custom: true },
  { id: "merguez", kind: "baguette", name: "באגט מרגז", priceAgorot: 4500, custom: true },
  { id: "omelette-sausage", kind: "baguette", name: "באגט חביתה עם נקנקיות", priceAgorot: 4500, custom: true },
  { id: "fries", kind: "side", name: "צ׳יפס", priceAgorot: 2200 },
  { id: "cigars", kind: "side", name: "סיגרים", priceAgorot: 2200 },
  { id: "kubbeh", kind: "side", name: "קובה נבולסייה", priceAgorot: 2200 },
  { id: "pastels", kind: "side", name: "פסטלים", priceAgorot: 2200 },
  { id: "onion-rings", kind: "side", name: "טבעות בצל", priceAgorot: 2200 },
  { id: "potato-balls", kind: "side", name: "כדור פירה", priceAgorot: 2200 },
  { id: "cola", kind: "drink", name: "פחית קולה", priceAgorot: 1100 },
  { id: "cola-zero", kind: "drink", name: "פחית קולה זירו", priceAgorot: 1100 },
  { id: "water", kind: "drink", name: "מים מינרלים נביעות", priceAgorot: 1100 },
  { id: "soda", kind: "drink", name: "סודה נורדיק", priceAgorot: 1100 },
  { id: "tropi-grape", kind: "drink", name: "תפוזינה ענבים — זכוכית", priceAgorot: 1100 },
  { id: "tropi-orange", kind: "drink", name: "תפוזינה תפוזים — זכוכית", priceAgorot: 1100 },
  { id: "cola-bottle", kind: "drink", name: "קוקה קולה — בקבוק גדול", priceAgorot: 1800 }
];

export const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

export const INGREDIENTS = [
  { id: "roll", name: "לחמניות באגט", unit: "יח׳" },
  { id: "egg", name: "ביצים", unit: "יח׳" },
  { id: "schnitzel-cutlet", name: "שניצלים", unit: "יח׳" },
  { id: "chicken-marinade", name: "עוף במרינדה", unit: "יח׳" },
  { id: "merguez-sausage", name: "נקניקיות מרגז", unit: "יח׳" },
  { id: "chicken-sausage-link", name: "נקנקיות עוף", unit: "יח׳" },
  { id: "shakshuka-portion", name: "שקשוקה (מנה)", unit: "מנה" },
  { id: "veg-tomato", name: "עגבניות", unit: "יח׳" },
  { id: "veg-cucumber", name: "מלפפונים", unit: "יח׳" },
  { id: "veg-pickle", name: "חמוצים", unit: "מנה" },
  { id: "veg-spicy", name: "שיפקה", unit: "מנה" },
  { id: "sauce-portion", name: "רטבים", unit: "מנה" },
  { id: "fries-portion", name: "צ׳יפס (מנה)", unit: "מנה" },
  { id: "cigar-piece", name: "סיגרים (יח׳)", unit: "יח׳" },
  { id: "kubbeh-piece", name: "קובה נבולסייה (יח׳)", unit: "יח׳" },
  { id: "pastel-piece", name: "פסטלים (יח׳)", unit: "יח׳" },
  { id: "onion-ring-portion", name: "טבעות בצל (מנה)", unit: "מנה" },
  { id: "potato-ball-portion", name: "כדור פירה (מנה)", unit: "מנה" },
  { id: "can-cola", name: "פחיות קולה", unit: "יח׳" },
  { id: "can-cola-zero", name: "פחיות קולה זירו", unit: "יח׳" },
  { id: "bottle-water", name: "מים 0.5 ל׳", unit: "יח׳" },
  { id: "can-soda", name: "סודה נורדיק", unit: "יח׳" },
  { id: "glass-grape", name: "תפוזינה ענבים", unit: "יח׳" },
  { id: "glass-orange", name: "תפוזינה תפוזים", unit: "יח׳" },
  { id: "bottle-cola", name: "קולה 1.5 ל׳", unit: "יח׳" },
  { id: "packaging", name: "אריזה", unit: "יח׳" }
];

export const INGREDIENT_BY_ID = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i]));

/**
 * Demo recipes only. Quantities and demo unit costs must be replaced by the business.
 * costAgorot is the DEMO purchase cost per ingredient unit.
 */
export const DEMO_UNIT_COSTS = {
  roll: 280,
  egg: 80,
  "schnitzel-cutlet": 900,
  "chicken-marinade": 850,
  "merguez-sausage": 700,
  "chicken-sausage-link": 550,
  "shakshuka-portion": 600,
  "veg-tomato": 40,
  "veg-cucumber": 40,
  "veg-pickle": 30,
  "veg-spicy": 20,
  "sauce-portion": 40,
  "fries-portion": 350,
  "cigar-piece": 250,
  "kubbeh-piece": 280,
  "pastel-piece": 250,
  "onion-ring-portion": 350,
  "potato-ball-portion": 300,
  "can-cola": 400,
  "can-cola-zero": 400,
  "bottle-water": 250,
  "can-soda": 350,
  "glass-grape": 400,
  "glass-orange": 400,
  "bottle-cola": 700,
  packaging: 60
};

const baguetteVeggies = [
  ["veg-tomato", 1],
  ["veg-cucumber", 1],
  ["veg-pickle", 1],
  ["sauce-portion", 1],
  ["packaging", 1]
];

function rec(productId, pairs) {
  return pairs.map(([ingredientId, qty]) => ({ productId, ingredientId, qty }));
}

export const RECIPES = [
  ...rec("omelette", [["roll", 1], ["egg", 2], ...baguetteVeggies]),
  ...rec("shakshuka", [["roll", 1], ["shakshuka-portion", 1], ...baguetteVeggies]),
  ...rec("chicken", [["roll", 1], ["chicken-marinade", 1], ...baguetteVeggies]),
  ...rec("schnitzel", [["roll", 1], ["schnitzel-cutlet", 1], ...baguetteVeggies]),
  ...rec("chicken-sausage", [["roll", 1], ["chicken-sausage-link", 2], ...baguetteVeggies]),
  ...rec("merguez", [["roll", 1], ["merguez-sausage", 2], ...baguetteVeggies]),
  ...rec("omelette-sausage", [["roll", 1], ["egg", 2], ["chicken-sausage-link", 1], ...baguetteVeggies]),
  ...rec("fries", [["fries-portion", 1], ["packaging", 1]]),
  ...rec("cigars", [["cigar-piece", 4], ["packaging", 1]]),
  ...rec("kubbeh", [["kubbeh-piece", 4], ["packaging", 1]]),
  ...rec("pastels", [["pastel-piece", 4], ["packaging", 1]]),
  ...rec("onion-rings", [["onion-ring-portion", 1], ["packaging", 1]]),
  ...rec("potato-balls", [["potato-ball-portion", 1], ["packaging", 1]]),
  ...rec("cola", [["can-cola", 1]]),
  ...rec("cola-zero", [["can-cola-zero", 1]]),
  ...rec("water", [["bottle-water", 1]]),
  ...rec("soda", [["can-soda", 1]]),
  ...rec("tropi-grape", [["glass-grape", 1]]),
  ...rec("tropi-orange", [["glass-orange", 1]]),
  ...rec("cola-bottle", [["bottle-cola", 1]])
];

export const EVENT_MENUS = {
  morning: { id: "morning", name: "בוקר על המסילה", offer: "אירוע בוקר" },
  lunch: { id: "lunch", name: "צהריים במשרד", offer: "ארוחת צוות" },
  table: { id: "table", name: "שולחן המסילה", offer: "שולחן המסילה" },
  custom: { id: "custom", name: "הרכבת תפריט", offer: "הרכב תפריט" }
};

export function recipeCostAgorot(productId, unitCosts = DEMO_UNIT_COSTS) {
  return RECIPES.filter((r) => r.productId === productId).reduce((sum, r) => {
    const unit = unitCosts[r.ingredientId];
    if (unit == null) return sum;
    return sum + Math.round(unit * r.qty);
  }, 0);
}

export function ingredientsForItems(items) {
  const need = {};
  for (const line of items) {
    const qty = Number(line.qty) || 0;
    for (const r of RECIPES.filter((x) => x.productId === line.productId)) {
      need[r.ingredientId] = (need[r.ingredientId] || 0) + r.qty * qty;
    }
  }
  return need;
}
