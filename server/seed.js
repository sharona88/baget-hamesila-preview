import { hashPin } from "../shared/crypto.js";
import { INGREDIENTS, DEMO_UNIT_COSTS, BUSINESS, TENANT_SLUG, EVENT_MENUS } from "../shared/catalog.js";
import { jerusalemDateISO } from "../shared/money.js";

function atDay(day, hour, minute = 0) {
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
}

export async function seedDemo(store, { email, pin, pinSalt, pinHash, tenantId } = {}) {
  const tenant = store.upsertTenant({
    id: tenantId || "tenant-baget-hamesila",
    slug: TENANT_SLUG,
    name: BUSINESS.name,
    settings: {
      woltCommissionDeliveryPercent: null,
      woltCommissionPickupPercent: null,
      phone: BUSINESS.phone,
      address: BUSINESS.address
    }
  });

  const existing = email ? store.findOwner(tenant.id, email) : null;
  if (email && !existing) {
    let salt = pinSalt, hash = pinHash;
    if (pin && (!salt || !hash)) {
      const got = await hashPin(pin);
      salt = got.salt;
      hash = got.hash;
    }
    if (salt && hash) {
      store.addOwner({
        tenantId: tenant.id,
        email: email.toLowerCase(),
        name: "בעלת העסק (דמו)",
        pinSalt: salt,
        pinHash: hash
      });
    }
  }

  const lowDefaults = {
    roll: { onHand: 12, lowStockAt: 30 },
    egg: { onHand: 28, lowStockAt: 24 },
    "schnitzel-cutlet": { onHand: 14, lowStockAt: 16 },
    "chicken-marinade": { onHand: 18, lowStockAt: 12 },
    "merguez-sausage": { onHand: 20, lowStockAt: 10 },
    "chicken-sausage-link": { onHand: 16, lowStockAt: 10 },
    "shakshuka-portion": { onHand: 10, lowStockAt: 8 },
    "veg-tomato": { onHand: 40, lowStockAt: 20 },
    "veg-cucumber": { onHand: 40, lowStockAt: 20 },
    "veg-pickle": { onHand: 30, lowStockAt: 15 },
    "veg-spicy": { onHand: 20, lowStockAt: 8 },
    "sauce-portion": { onHand: 50, lowStockAt: 20 },
    "fries-portion": { onHand: 15, lowStockAt: 10 },
    "cigar-piece": { onHand: 24, lowStockAt: 16 },
    "kubbeh-piece": { onHand: 20, lowStockAt: 16 },
    "pastel-piece": { onHand: 16, lowStockAt: 12 },
    "onion-ring-portion": { onHand: 10, lowStockAt: 6 },
    "potato-ball-portion": { onHand: 8, lowStockAt: 6 },
    "can-cola": { onHand: 24, lowStockAt: 12 },
    "can-cola-zero": { onHand: 18, lowStockAt: 12 },
    "bottle-water": { onHand: 20, lowStockAt: 10 },
    "can-soda": { onHand: 12, lowStockAt: 8 },
    "glass-grape": { onHand: 10, lowStockAt: 6 },
    "glass-orange": { onHand: 10, lowStockAt: 6 },
    "bottle-cola": { onHand: 8, lowStockAt: 4 },
    packaging: { onHand: 80, lowStockAt: 40 }
  };

  if (!store.listInventory(tenant.id).length) {
    for (const ing of INGREDIENTS) {
      const d = lowDefaults[ing.id] || { onHand: 10, lowStockAt: 5 };
      store.upsertInventory({
        tenantId: tenant.id,
        id: ing.id,
        name: ing.name,
        unit: ing.unit,
        onHand: d.onHand,
        lowStockAt: d.lowStockAt,
        lastPurchaseCostAgorot: DEMO_UNIT_COSTS[ing.id] ?? null,
        supplier: "ספק דמו",
        demo: true
      });
    }
  }

  const today = jerusalemDateISO();
  if (!store.listOrders(tenant.id).length) {
    store.addOrder({
      tenantId: tenant.id,
      channel: "pickup",
      status: "new",
      paymentStatus: "paid",
      fulfillment: "pickup",
      customerName: "נועה כהן",
      customerPhone: "0501230001",
      pickupAt: atDay(today, 12, 30),
      items: [
        { productId: "schnitzel", name: "באגט שניצל", qty: 2, unitPriceAgorot: 4500, veggies: ["עגבניה", "מלפפון ירוק"], sauces: ["מיונז שום"], salads: "" },
        { productId: "fries", name: "צ׳יפס", qty: 1, unitPriceAgorot: 2200, veggies: [], sauces: [], salads: "" }
      ],
      totalAgorot: 11200,
      currency: "ILS",
      demo: true,
      notes: "דמו — שולם בכרטיס (מצב בדיקה)"
    });
    store.addOrder({
      tenantId: tenant.id,
      channel: "whatsapp",
      status: "preparing",
      paymentStatus: "unpaid",
      fulfillment: "pickup",
      customerName: "יוסף לוי",
      customerPhone: "0521230002",
      pickupAt: atDay(today, 13, 0),
      items: [
        { productId: "omelette", name: "באגט חביתה", qty: 1, unitPriceAgorot: 4200, veggies: ["עגבניה"], sauces: ["חרדל"], salads: "" },
        { productId: "cola", name: "פחית קולה", qty: 1, unitPriceAgorot: 1100, veggies: [], sauces: [], salads: "" }
      ],
      totalAgorot: 5300,
      currency: "ILS",
      demo: true,
      notes: "דמו — הגיע בוואטסאפ",
      stockDeducted: true
    });
    store.addOrder({
      tenantId: tenant.id,
      channel: "wolt",
      status: "ready",
      paymentStatus: "paid",
      fulfillment: "wolt_delivery",
      customerName: "לקוח וולט",
      customerPhone: "",
      pickupAt: atDay(today, 14, 15),
      items: [
        { productId: "merguez", name: "באגט מרגז", qty: 1, unitPriceAgorot: 4500, veggies: [], sauces: [], salads: "" },
        { productId: "kubbeh", name: "קובה נבולסייה", qty: 1, unitPriceAgorot: 2200, veggies: [], sauces: [], salads: "" }
      ],
      totalAgorot: 6700,
      currency: "ILS",
      woltOrderId: "demo-wolt-1001",
      demo: true,
      notes: "דמו — יובא מדוח וולט, אין חיבור חי",
      stockDeducted: true
    });
    store.addOrder({
      tenantId: tenant.id,
      channel: "event",
      status: "new",
      paymentStatus: "unpaid",
      fulfillment: "own_delivery",
      customerName: "משרד הדוגמה",
      customerPhone: "026230000",
      eventDate: today,
      pickupAt: atDay(today, 11, 0),
      guests: 25,
      menuId: "lunch",
      items: [{ productId: "other", name: EVENT_MENUS.lunch.name, qty: 1, unitPriceAgorot: 0, veggies: [], sauces: [], salads: "" }],
      totalAgorot: 0,
      currency: "ILS",
      demo: true,
      notes: "דמו — ארוחת צוות, מחיר מגש עדיין לא נקבע"
    });
    store.addOrder({
      tenantId: tenant.id,
      channel: "site",
      status: "collected",
      paymentStatus: "paid",
      fulfillment: "pickup",
      customerName: "דנה שמש",
      customerPhone: "0541230003",
      pickupAt: atDay(today, 10, 0),
      items: [{ productId: "chicken", name: "באגט מרינדה עוף", qty: 1, unitPriceAgorot: 4200, veggies: ["חמוצים"], sauces: ["ברבקיו"], salads: "" }],
      totalAgorot: 4200,
      currency: "ILS",
      demo: true,
      stockDeducted: true
    });
  }

  if (!store.listQuotes(tenant.id).length) {
    store.addQuote({
      tenantId: tenant.id,
      menuId: "morning",
      eventDate: today,
      guests: 12,
      customerName: "רונית",
      customerPhone: "0509870001",
      source: "reels",
      status: "new",
      notes: "דמו — בקשה מהאתר",
      demo: true
    });
    store.addQuote({
      tenantId: tenant.id,
      menuId: "table",
      eventDate: today,
      guests: 40,
      customerName: "משפחת אברהם",
      customerPhone: "0529870002",
      source: "",
      status: "sent",
      notes: "דמו — הצעה נשלחה בוואטסאפ",
      demo: true
    });
  }

  if (!store.listExpenses(tenant.id).length) {
    store.addExpense({
      tenantId: tenant.id,
      amountAgorot: 8500,
      category: "גז",
      description: "מילוי גז — דמו",
      spentOn: today,
      demo: true
    });
    store.addPurchase({
      tenantId: tenant.id,
      itemId: "roll",
      qty: 40,
      totalAgorot: 11200,
      purchasedAt: today,
      supplier: "מאפייה (דמו)",
      notes: "רכישת דמו",
      demo: true
    });
  }

  return tenant;
}
