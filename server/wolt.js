import { verifyHmacSignature, sha256Hex, safeEq } from "../shared/crypto.js";
import { PRODUCT_BY_ID, PRODUCTS } from "../shared/catalog.js";
import { toAgorot } from "../shared/money.js";

function header(req, name) {
  const h = req.headers;
  if (!h) return "";
  if (typeof h.get === "function") return h.get(name) || "";
  return h[name] || h[name.toLowerCase()] || "";
}

function deep(obj, paths) {
  for (const path of paths) {
    const val = path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
    if (val != null && val !== "") return val;
  }
  return "";
}

function matchProduct(name) {
  const n = String(name || "").trim();
  if (!n) return null;
  if (PRODUCT_BY_ID[n]) return PRODUCT_BY_ID[n];
  const lower = n.replace(/\s+/g, " ").toLowerCase();
  return PRODUCTS.find((p) => p.name.toLowerCase() === lower || p.id === lower) || null;
}

export function mapWoltOrder(payload, tenantId) {
  const order = payload.order && typeof payload.order === "object" ? { ...payload, ...payload.order } : payload;
  const woltId = String(deep(order, ["id", "order.id", "wolt_order_reference_id", "order_reference_id", "order_id"]) || "");
  const basket = order.basket || order.items || order.contents || order.order_items || [];
  const linesSrc = Array.isArray(basket) ? basket : basket.items || basket.rows || [];
  const items = linesSrc.map((line) => {
    const name = line.name || line.item_name || line.title || line.description || line.end_amount?.name || "";
    const product = matchProduct(line.sku || line.identifier || line.id || name);
    const qty = Number(line.count || line.qty || line.quantity || 1);
    let unit = line.unit_price || line.baseprice || line.price || line.unitPrice;
    if (unit && typeof unit === "object") unit = unit.amount ?? unit.value;
    const unitAgorot = product
      ? product.priceAgorot
      : Math.round(Number(unit || 0) * (Number(unit) > 500 ? 1 : 100));
    return {
      productId: product ? product.id : String(line.sku || line.identifier || "other"),
      name: product ? product.name : String(name || "פריט מוולט"),
      qty,
      unitPriceAgorot: unitAgorot,
      veggies: [],
      sauces: [],
      salads: ""
    };
  }).filter((x) => x.qty > 0);

  let total = items.reduce((s, i) => s + i.unitPriceAgorot * i.qty, 0);
  const listed = deep(order, ["price.amount", "basket.total.amount", "total", "subtotal"]);
  if (listed !== "") {
    const n = Number(listed);
    if (Number.isFinite(n) && n > 0) total = n > 5000 ? Math.round(n) : toAgorot(n);
  }

  const fulfillmentRaw = String(deep(order, ["delivery.type", "delivery_method", "type", "fulfillment"]) || "").toLowerCase();
  const fulfillment = /pickup|takeaway|take-away|איסוף/.test(fulfillmentRaw) ? "wolt_pickup" : "wolt_delivery";

  return {
    tenantId,
    channel: "wolt",
    status: "new",
    paymentStatus: "paid",
    fulfillment,
    customerName: String(deep(order, ["customer.name", "consumer.name", "recipient.name"]) || "לקוח וולט"),
    customerPhone: String(deep(order, ["customer.phone", "consumer.phone", "recipient.phone_number"]) || ""),
    pickupAt: deep(order, ["pickup.eta", "adjusted_pickup_time", "preorder_time"]) || null,
    deliveryAddress: String(deep(order, ["delivery.location.formatted_address", "dropoff.location.formatted_address"]) || ""),
    notes: String(deep(order, ["comment", "notes", "venue_comment"]) || ""),
    items,
    totalAgorot: total,
    currency: "ILS",
    woltOrderId: woltId,
    sourceMeta: { provider: "wolt", mapped: true },
    demo: false
  };
}

export async function verifyWoltWebhook(req, raw, secrets) {
  const secret = secrets.woltWebhookSecret || "";
  if (!secret) return { ok: false, reason: "not_configured" };
  const sig = header(req, "wolt-signature") || header(req, "x-wolt-signature") || header(req, "x-webhook-signature");
  const bearer = (header(req, "authorization") || "").replace(/^Bearer\s+/i, "");
  const hmacOk = sig ? await verifyHmacSignature(secret, raw, sig) : false;
  const bearerOk = bearer && safeEq(bearer, secret);
  if (!hmacOk && !bearerOk) return { ok: false, reason: "bad_signature" };
  let body;
  try { body = JSON.parse(raw); } catch { return { ok: false, reason: "bad_json" }; }
  const orderId = String(body.id || body.order?.id || body.wolt_order_reference_id || (await sha256Hex(raw)));
  return { ok: true, payload: body, idempotencyKey: orderId };
}

/**
 * Flexible CSV import for Wolt sales / payout / custom exports.
 * Recognises English and Hebrew headers. Dedup is done by the caller via wolt order id.
 */
export function parseWoltCsv(text) {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const lines = src.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], error: "הקובץ ריק" };
  const delim = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const cells = (line) => {
    const out = [];
    let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i++; }
        else q = !q;
      } else if (ch === delim && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = cells(lines[0]).map((h) => h.replace(/^"|"$/g, "").trim());
  const norm = (h) => h.toLowerCase().replace(/["']/g, "").replace(/\s+/g, " ").trim();
  const idx = {};
  headers.forEach((h, i) => { idx[norm(h)] = i; });
  const col = (...names) => {
    for (const n of names) {
      if (idx[norm(n)] != null) return idx[norm(n)];
    }
    return -1;
  };
  const iId = col("order_id", "order id", "id", "wolt order id", "מספר הזמנה", "מס׳ הזמנה", "מזהה");
  const iDate = col("date", "created", "created_at", "order date", "תאריך", "תאריך הזמנה");
  const iItem = col("item", "item_name", "product", "name", "פריט", "מנה", "שם פריט");
  const iQty = col("qty", "quantity", "count", "כמות");
  const iTotal = col("total", "sum", "net", "gross", "amount", "sales", "סה״כ", "סכום", "מחזור");
  const iType = col("type", "delivery_type", "fulfillment", "סוג", "משלוח");
  const iComm = col("commission", "fee", "wolt_fee", "עמלה");
  const iName = col("customer", "customer_name", "שם לקוח");

  if (iId < 0 && iTotal < 0 && iItem < 0) {
    return { rows: [], error: "לא זוהו כותרות מתאימות בקובץ. נדרשות לפחות עמודות של מזהה הזמנה, פריט או סכום." };
  }

  const at = (row, i) => (i >= 0 ? row[i] || "" : "");
  const grouped = new Map();
  for (const line of lines.slice(1)) {
    const row = cells(line);
    if (!row.some((c) => c)) continue;
    const id = at(row, iId) || `csv-${lines.indexOf(line)}`;
    if (!grouped.has(id)) {
      grouped.set(id, {
        woltOrderId: String(id),
        date: at(row, iDate),
        customerName: at(row, iName) || "לקוח וולט",
        fulfillment: /pickup|takeaway|איסוף/i.test(at(row, iType)) ? "wolt_pickup" : "wolt_delivery",
        commission: at(row, iComm),
        items: [],
        totalRaw: at(row, iTotal)
      });
    }
    const g = grouped.get(id);
    const itemName = at(row, iItem);
    const qty = Number(at(row, iQty) || 1) || 1;
    if (itemName) {
      const product = matchProduct(itemName);
      const unit = product ? product.priceAgorot : 0;
      g.items.push({
        productId: product ? product.id : "other",
        name: product ? product.name : itemName,
        qty,
        unitPriceAgorot: unit,
        veggies: [],
        sauces: [],
        salads: ""
      });
    }
    if (at(row, iTotal)) g.totalRaw = at(row, iTotal);
  }

  const rows = [...grouped.values()].map((g) => {
    let total = g.items.reduce((s, i) => s + i.unitPriceAgorot * i.qty, 0);
    const listed = Number(String(g.totalRaw).replace(/[^\d.]/g, ""));
    if (listed > 0) total = listed > 5000 ? Math.round(listed) : toAgorot(listed);
    if (!g.items.length) {
      g.items.push({ productId: "other", name: "מכירה מוולט", qty: 1, unitPriceAgorot: total, veggies: [], sauces: [], salads: "" });
    }
    return {
      woltOrderId: g.woltOrderId,
      customerName: g.customerName,
      fulfillment: g.fulfillment,
      items: g.items,
      totalAgorot: total,
      pickupAt: g.date || null,
      commissionRaw: g.commission
    };
  });
  return { rows, error: null };
}
