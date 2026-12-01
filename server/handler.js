import { hashToken, randomToken, verifyPin, sha256Hex } from "../shared/crypto.js";
import { PRODUCT_BY_ID, RECIPES, INGREDIENTS, INGREDIENT_BY_ID, EVENT_MENUS, ingredientsForItems, recipeCostAgorot } from "../shared/catalog.js";
import { jerusalemDateISO, shekel } from "../shared/money.js";
import { getProvider, mockProvider } from "./payments.js";
import { mapWoltOrder, verifyWoltWebhook, parseWoltCsv } from "./wolt.js";

const ACTIVE_STATUSES = new Set(["pending_payment", "new", "preparing", "ready", "out_for_delivery"]);
const PREP_STATUSES = new Set(["new", "paid", "preparing", "ready", "out_for_delivery"]);
const STOCK_STATUSES = new Set(["preparing", "ready", "out_for_delivery", "delivered", "collected"]);

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra.headers
    }
  });
}

function text(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", ...headers } });
}

function corsHeaders(origin, allowOrigins) {
  const allow = !origin || allowOrigins.includes(origin) || allowOrigins.includes("*")
    ? (origin || "*")
    : allowOrigins[0] || "*";
  return {
    "access-control-allow-origin": allow,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type, authorization, x-webhook-signature, x-grow-secret, wolt-signature, x-wolt-signature, idempotency-key",
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "vary": "origin"
  };
}

function pathOf(url, apiBasePath) {
  let p = url.pathname;
  if (apiBasePath && p.startsWith(apiBasePath)) p = p.slice(apiBasePath.length) || "/";
  if (!p.startsWith("/")) p = "/" + p;
  return p.replace(/\/+$/, "") || "/";
}

async function readBody(req) {
  return await req.text();
}

function bearer(req) {
  const h = req.headers.get("authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : "";
}

function unitCostsFromInventory(inv) {
  const costs = {};
  for (const row of inv) {
    if (row.lastPurchaseCostAgorot != null) costs[row.id] = row.lastPurchaseCostAgorot;
  }
  return costs;
}

function orderDay(order) {
  return String(order.pickupAt || order.eventDate || order.createdAt || "").slice(0, 10);
}

function deductStock(store, tenantId, order) {
  if (order.stockDeducted) return order;
  const need = ingredientsForItems(order.items || []);
  for (const [id, qty] of Object.entries(need)) store.adjustInventory(tenantId, id, -qty);
  return store.updateOrder(tenantId, order.id, { stockDeducted: true });
}

function publicOrder(o) {
  return {
    id: o.id,
    channel: o.channel,
    status: o.status,
    paymentStatus: o.paymentStatus,
    fulfillment: o.fulfillment,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    pickupAt: o.pickupAt,
    deliveryAddress: o.deliveryAddress,
    notes: o.notes,
    items: o.items,
    totalAgorot: o.totalAgorot,
    woltOrderId: o.woltOrderId || null,
    demo: !!o.demo,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    eventDate: o.eventDate || null,
    menuId: o.menuId || null,
    guests: o.guests || null,
    invoiceReady: !!o.invoiceReady
  };
}

function sanitizeOwner(o) {
  if (!o) return null;
  return { id: o.id, email: o.email, name: o.name, tenantId: o.tenantId };
}

export function createHandler({ store, env, apiBasePath = "" }) {
  const allowOrigins = (env.allowOrigins || ["*"]).slice();

  async function applyPaidEvent(tenant, event) {
    if (!event.idempotencyKey) return { status: 400, body: { error: "missing_idempotency_key" } };
    const recorded = store.addWebhook({
      tenantId: tenant.id,
      provider: event.provider,
      idempotencyKey: event.idempotencyKey,
      signatureOk: true,
      payloadHash: await sha256Hex(JSON.stringify({ orderId: event.orderId, amount: event.amountAgorot, status: event.reason })),
      orderId: event.orderId || null
    });
    if (recorded.duplicate) return { status: 200, body: { ok: true, duplicate: true, orderId: recorded.event.orderId } };
    if (!event.paid) return { status: 200, body: { ok: true, ignored: event.reason } };

    let order = event.orderId ? store.getOrder(tenant.id, event.orderId) : null;
    if (!order && event.sessionId) {
      const sess = store.getPaymentSession(tenant.id, event.sessionId);
      if (sess) order = store.getOrder(tenant.id, sess.orderId);
    }
    if (!order) return { status: 200, body: { ok: true, ignored: "order_not_found" } };
    if (event.amountAgorot && event.amountAgorot !== order.totalAgorot) {
      return { status: 409, body: { error: "amount_mismatch" } };
    }
    const updated = store.updateOrder(tenant.id, order.id, {
      paymentStatus: "paid",
      status: order.status === "pending_payment" ? "new" : order.status
    });
    if (event.sessionId) store.updatePaymentSession(tenant.id, event.sessionId, { status: "paid" });
    return { status: 200, body: { ok: true, orderId: updated.id, paymentStatus: "paid" } };
  }

  async function handlePayWebhook(req, url, providerId) {
    const provider = getProvider(providerId);
    if (!provider) return json({ error: "unknown_provider" }, 404);
    const raw = await readBody(req);
    const slug = url.searchParams.get("tenant") || env.defaultTenant;
    const tenant = store.getTenantBySlug(slug);
    if (!tenant) return json({ error: "tenant_not_found" }, 404);
    const verified = await provider.verifyWebhook(req, raw, env.secrets, url);
    if (!verified.ok) return json({ error: verified.reason }, verified.reason === "not_configured" ? 503 : 401);
    const result = await applyPaidEvent(tenant, verified.event);
    return json(result.body, result.status);
  }

  async function requireOwner(req, tenant) {
    const token = bearer(req);
    const sess = await store.getSession(token);
    if (!sess || !sess.tenant || sess.tenant.id !== tenant.id) {
      return { error: json({ error: "login_required" }, 401) };
    }
    return { sess };
  }

  return async function handle(req) {
    const url = new URL(req.url);
    const origin = req.headers.get("origin") || "";
    const cors = corsHeaders(origin, allowOrigins);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const wrap = (res) => {
      const headers = new Headers(res.headers);
      for (const [k, v] of Object.entries(cors)) headers.set(k, v);
      return new Response(res.body, { status: res.status, headers });
    };

    try {
      const path = pathOf(url, apiBasePath);
      const parts = path.split("/").filter(Boolean);

      if (path === "/api/health" || path === "/health") {
        return wrap(json({ ok: true, service: "baget-hamesila", preview: !!env.preview, payments: env.paymentProvider, woltLive: false }));
      }

      if (path.startsWith("/api/pay/webhook/") && req.method === "POST") {
        return wrap(await handlePayWebhook(req, url, parts[3]));
      }
      if (path === "/api/wolt/webhook" && req.method === "POST") {
        const raw = await readBody(req);
        const verified = await verifyWoltWebhook(req, raw, env.secrets);
        if (!verified.ok) return wrap(json({ error: verified.reason, live: false }, verified.reason === "not_configured" ? 503 : 401));
        const slug = url.searchParams.get("tenant") || env.defaultTenant;
        const tenant = store.getTenantBySlug(slug);
        if (!tenant) return wrap(json({ error: "tenant_not_found" }, 404));
        const mapped = mapWoltOrder(verified.payload, tenant.id);
        if (!mapped.woltOrderId) mapped.woltOrderId = verified.idempotencyKey;
        const existing = store.findOrderByWoltId(tenant.id, mapped.woltOrderId);
        if (existing) return wrap(json({ ok: true, duplicate: true, orderId: existing.id, live: false }));
        const hook = store.addWebhook({
          tenantId: tenant.id,
          provider: "wolt",
          idempotencyKey: mapped.woltOrderId,
          signatureOk: true,
          payloadHash: await sha256Hex(raw),
          orderId: null
        });
        if (hook.duplicate) return wrap(json({ ok: true, duplicate: true, live: false }));
        const order = store.addOrder(mapped);
        return wrap(json({ ok: true, orderId: order.id, live: false }));
      }

      if (parts[0] !== "api" || parts[1] !== "v1" || !parts[2]) return wrap(json({ error: "not_found" }, 404));
      const tenant = store.getTenantBySlug(parts[2]);
      if (!tenant) return wrap(json({ error: "tenant_not_found" }, 404));
      const rest = "/" + parts.slice(3).join("/");

      if (rest === "/auth/login" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const owner = store.findOwner(tenant.id, body.email);
        if (!owner || !(await verifyPin(String(body.pin || body.password || ""), owner.pinSalt, owner.pinHash))) {
          return wrap(json({ error: "פרטי הכניסה שגויים" }, 401));
        }
        const { token } = await store.createSession(tenant.id, owner.id);
        return wrap(json({ token, user: sanitizeOwner(owner), tenant: { slug: tenant.slug, name: tenant.name, preview: !!env.preview } }));
      }

      if (rest === "/public/status" && req.method === "GET") {
        return wrap(json({
          name: tenant.name,
          preview: !!env.preview,
          payments: { mode: env.paymentProvider, testMode: env.paymentProvider === "mock" },
          woltLive: false
        }));
      }

      if (rest === "/orders" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const items = Array.isArray(body.items) ? body.items : [];
        const built = items.map((line) => {
          const p = PRODUCT_BY_ID[line.productId];
          const qty = Math.max(1, Number(line.qty) || 1);
          return {
            productId: p ? p.id : line.productId,
            name: p ? p.name : String(line.name || "פריט"),
            qty,
            unitPriceAgorot: p ? p.priceAgorot : Number(line.unitPriceAgorot) || 0,
            veggies: line.veggies || [],
            sauces: line.sauces || [],
            salads: line.salads || ""
          };
        });
        if (!built.length) return wrap(json({ error: "העגלה ריקה" }, 400));
        const totalAgorot = built.reduce((s, i) => s + i.unitPriceAgorot * i.qty, 0);
        const channel = body.channel || "site";
        const order = store.addOrder({
          tenantId: tenant.id,
          channel,
          status: body.status || "new",
          paymentStatus: body.paymentStatus || "unpaid",
          fulfillment: body.fulfillment || "pickup",
          customerName: String(body.customerName || "").trim(),
          customerPhone: String(body.customerPhone || "").trim(),
          pickupAt: body.pickupAt || null,
          deliveryAddress: body.deliveryAddress || "",
          notes: body.notes || "",
          items: built,
          totalAgorot,
          currency: "ILS",
          demo: !!env.preview || !!body.demo,
          sourceMeta: { via: "public", src: body.src || "" }
        });
        return wrap(json({ ok: true, order: publicOrder(order) }));
      }

      if (rest === "/quotes" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const menuId = body.menuId || "custom";
        if (!EVENT_MENUS[menuId]) return wrap(json({ error: "תפריט לא מוכר" }, 400));
        const quote = store.addQuote({
          tenantId: tenant.id,
          menuId,
          eventDate: body.eventDate || null,
          guests: Number(body.guests) || null,
          customerName: String(body.customerName || "").trim(),
          customerPhone: String(body.customerPhone || "").trim(),
          source: body.src || "",
          status: "new",
          notes: body.notes || "",
          demo: !!env.preview
        });
        return wrap(json({ ok: true, quote }));
      }

      if (rest === "/checkout" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const items = Array.isArray(body.items) ? body.items : [];
        const built = items.map((line) => {
          const p = PRODUCT_BY_ID[line.productId];
          const qty = Math.max(1, Number(line.qty) || 1);
          return {
            productId: p ? p.id : line.productId,
            name: p ? p.name : String(line.name || "פריט"),
            qty,
            unitPriceAgorot: p ? p.priceAgorot : Number(line.unitPriceAgorot) || 0,
            veggies: line.veggies || [],
            sauces: line.sauces || [],
            salads: line.salads || ""
          };
        });
        if (!built.length) return wrap(json({ error: "העגלה ריקה" }, 400));
        if (!String(body.customerName || "").trim() || !String(body.customerPhone || "").trim()) {
          return wrap(json({ error: "נא למלא שם וטלפון" }, 400));
        }
        const totalAgorot = built.reduce((s, i) => s + i.unitPriceAgorot * i.qty, 0);
        const order = store.addOrder({
          tenantId: tenant.id,
          channel: "pickup",
          status: "pending_payment",
          paymentStatus: "pending",
          fulfillment: "pickup",
          customerName: String(body.customerName).trim(),
          customerPhone: String(body.customerPhone).trim(),
          pickupAt: body.pickupAt || null,
          notes: body.notes || "",
          items: built,
          totalAgorot,
          currency: "ILS",
          demo: !!env.preview,
          sourceMeta: { via: "checkout", testMode: env.paymentProvider === "mock" }
        });
        const provider = getProvider(env.paymentProvider) || mockProvider;
        const token = randomToken(24);
        const session = store.addPaymentSession({
          tenantId: tenant.id,
          orderId: order.id,
          provider: provider.id,
          status: "created",
          amountAgorot: totalAgorot,
          tokenHash: await hashToken(token),
          expiresAt: new Date(Date.now() + 45 * 60 * 1000).toISOString()
        });
        const checkoutUrl = `${env.publicBase || ""}/pay/index.html?tenant=${encodeURIComponent(tenant.slug)}&session=${encodeURIComponent(token)}`;
        const created = await provider.createCheckout(order, { sessionId: session.id, checkoutUrl });
        if (!created.ok && provider.id !== "mock") {
          store.updateOrder(tenant.id, order.id, { status: "cancelled", paymentStatus: "failed" });
          return wrap(json({ error: created.message || "סליקה עדיין לא הוגדרה. בתצוגה המקדימה התשלום הוא במצב בדיקה." }, 503));
        }
        return wrap(json({
          ok: true,
          testMode: provider.id === "mock",
          orderId: order.id,
          checkoutUrl: created.url || checkoutUrl,
          amountAgorot: totalAgorot
        }));
      }

      if (rest.startsWith("/pay/session/") && req.method === "GET") {
        const token = decodeURIComponent(parts[parts.length - 1] || "");
        const sess = store.findPaymentSessionByHash(tenant.id, await hashToken(token));
        if (!sess) return wrap(json({ error: "session_not_found" }, 404));
        if (new Date(sess.expiresAt).getTime() < Date.now()) return wrap(json({ error: "session_expired" }, 410));
        const order = store.getOrder(tenant.id, sess.orderId);
        return wrap(json({
          testMode: true,
          status: sess.status,
          amountAgorot: sess.amountAgorot,
          amountLabel: shekel(sess.amountAgorot),
          order: order ? publicOrder(order) : null,
          business: { name: tenant.name, address: "בית לחם 34, ירושלים" }
        }));
      }

      if (rest === "/pay/sandbox/confirm" && req.method === "POST") {
        if (env.paymentProvider !== "mock") return wrap(json({ error: "sandbox_disabled" }, 403));
        const body = JSON.parse((await readBody(req)) || "{}");
        const token = String(body.sessionToken || "");
        const sess = store.findPaymentSessionByHash(tenant.id, await hashToken(token));
        if (!sess) return wrap(json({ error: "session_not_found" }, 404));
        if (sess.status === "paid") return wrap(json({ ok: true, duplicate: true, orderId: sess.orderId }));
        if (new Date(sess.expiresAt).getTime() < Date.now()) return wrap(json({ error: "session_expired" }, 410));
        const fail = !!body.fail;
        const payload = {
          status: fail ? "failed" : "paid",
          orderId: sess.orderId,
          sessionId: sess.id,
          amountAgorot: sess.amountAgorot,
          idempotencyKey: `mock:${sess.id}:paid`,
          testMode: true
        };
        const signed = await mockProvider.signPayload(env.secrets, payload);
        const webhookReq = new Request(`${url.origin}/api/pay/webhook/mock?tenant=${tenant.slug}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-webhook-signature": signed.signature },
          body: signed.raw
        });
        const verified = await mockProvider.verifyWebhook(webhookReq, signed.raw, env.secrets);
        if (!verified.ok) return wrap(json({ error: "sign_failed" }, 500));
        const result = await applyPaidEvent(tenant, verified.event);
        if (fail) {
          store.updatePaymentSession(tenant.id, sess.id, { status: "failed" });
          store.updateOrder(tenant.id, sess.orderId, { paymentStatus: "failed", status: "cancelled" });
          return wrap(json({ ok: true, failed: true, orderId: sess.orderId }));
        }
        return wrap(json(result.body, result.status));
      }

      if (rest === "/auth/logout" && req.method === "POST") {
        await store.deleteSession(bearer(req));
        return wrap(json({ ok: true }));
      }

      const auth = await requireOwner(req, tenant);
      if (auth.error) return wrap(auth.error);
      const { sess } = auth;

      if (rest === "/auth/me" && req.method === "GET") {
        return wrap(json({
          user: sanitizeOwner(sess.owner),
          tenant: { slug: tenant.slug, name: tenant.name, settings: tenant.settings, preview: !!env.preview },
          woltLive: false,
          payments: { mode: env.paymentProvider, testMode: env.paymentProvider === "mock" }
        }));
      }

      if (rest === "/orders" && req.method === "GET") {
        const rows = store.listOrders(tenant.id, { channel: url.searchParams.get("channel") || "", status: url.searchParams.get("status") || "", day: url.searchParams.get("day") || "" });
        return wrap(json({ orders: rows.map(publicOrder) }));
      }

      if (rest.startsWith("/orders/") && req.method === "PATCH") {
        const id = parts[4];
        const body = JSON.parse((await readBody(req)) || "{}");
        const allowed = {};
        for (const k of ["status", "notes", "deliveryAddress", "pickupAt", "fulfillment"]) {
          if (body[k] != null) allowed[k] = body[k];
        }
        let order = store.updateOrder(tenant.id, id, allowed);
        if (!order) return wrap(json({ error: "order_not_found" }, 404));
        if (STOCK_STATUSES.has(order.status)) order = deductStock(store, tenant.id, order);
        return wrap(json({ order: publicOrder(order) }));
      }

      if (rest === "/prep" && req.method === "GET") {
        const day = url.searchParams.get("day") || jerusalemDateISO();
        const orders = store.listOrders(tenant.id).filter((o) => {
          if (o.paymentStatus === "pending" || o.status === "pending_payment" || o.status === "cancelled") return false;
          if (!PREP_STATUSES.has(o.status) && o.status !== "delivered" && o.status !== "collected") return false;
          return orderDay(o) === day;
        });
        const need = ingredientsForItems(orders.flatMap((o) => o.items));
        const inv = store.listInventory(tenant.id);
        const invMap = Object.fromEntries(inv.map((i) => [i.id, i]));
        const lines = Object.entries(need).map(([id, qty]) => {
          const meta = INGREDIENT_BY_ID[id] || { name: id, unit: "יח׳" };
          const onHand = invMap[id]?.onHand ?? null;
          return {
            id,
            name: meta.name,
            unit: meta.unit,
            qty,
            onHand,
            short: onHand != null && onHand < qty,
            demo: true
          };
        }).sort((a, b) => a.name.localeCompare(b.name, "he"));
        return wrap(json({ day, orders: orders.length, lines, demo: true, note: "הכמויות לפי מתכוני דמו עד שהעסק יזין מתכון אמיתי." }));
      }

      if (rest === "/inventory" && req.method === "GET") {
        const rows = store.listInventory(tenant.id).map((r) => ({
          ...r,
          name: r.name || INGREDIENT_BY_ID[r.id]?.name || r.id,
          unit: r.unit || INGREDIENT_BY_ID[r.id]?.unit || "יח׳",
          low: Number(r.onHand) <= Number(r.lowStockAt)
        }));
        return wrap(json({ items: rows, alerts: rows.filter((r) => r.low) }));
      }

      if (rest === "/inventory" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (body.purchase) {
          const p = body.purchase;
          const itemId = p.itemId;
          const qty = Number(p.qty);
          const totalAgorot = Number(p.totalAgorot);
          if (!itemId || !(qty > 0) || !(totalAgorot >= 0)) return wrap(json({ error: "חסרים פרטי רכישה" }, 400));
          store.adjustInventory(tenant.id, itemId, qty);
          const unitCost = Math.round(totalAgorot / qty);
          store.setInventoryCost(tenant.id, itemId, unitCost);
          const row = store.addPurchase({
            tenantId: tenant.id,
            itemId,
            qty,
            totalAgorot,
            purchasedAt: p.purchasedAt || jerusalemDateISO(),
            supplier: p.supplier || "",
            notes: p.notes || "",
            demo: !!env.preview
          });
          return wrap(json({ ok: true, purchase: row, items: store.listInventory(tenant.id) }));
        }
        if (body.item) {
          const it = body.item;
          const row = store.upsertInventory({
            tenantId: tenant.id,
            id: it.id,
            name: it.name,
            unit: it.unit || "יח׳",
            onHand: Number(it.onHand) || 0,
            lowStockAt: Number(it.lowStockAt) || 0,
            lastPurchaseCostAgorot: it.lastPurchaseCostAgorot ?? null,
            supplier: it.supplier || "",
            demo: !!env.preview
          });
          return wrap(json({ ok: true, item: row }));
        }
        return wrap(json({ error: "bad_request" }, 400));
      }

      if (rest === "/costing" && req.method === "GET") {
        const inv = store.listInventory(tenant.id);
        const costs = unitCostsFromInventory(inv);
        const deliveryPct = tenant.settings.woltCommissionDeliveryPercent;
        const pickupPct = tenant.settings.woltCommissionPickupPercent;
        const products = Object.values(PRODUCT_BY_ID).map((p) => {
          const food = recipeCostAgorot(p.id, costs);
          const row = {
            id: p.id,
            name: p.name,
            kind: p.kind,
            priceAgorot: p.priceAgorot,
            foodCostAgorot: food,
            pickupMarginAgorot: p.priceAgorot - food,
            demo: true
          };
          if (deliveryPct == null || deliveryPct === "") {
            row.woltDeliveryNote = "עמלת וולט עדיין לא הוזנה מהחוזה";
          } else {
            const fee = Math.round(p.priceAgorot * Number(deliveryPct) / 100);
            row.woltDeliveryFeeAgorot = fee;
            row.woltDeliveryMarginAgorot = p.priceAgorot - food - fee;
          }
          if (pickupPct == null || pickupPct === "") {
            row.woltPickupNote = "עמלת איסוף וולט עדיין לא הוזנה";
          } else {
            const fee = Math.round(p.priceAgorot * Number(pickupPct) / 100);
            row.woltPickupFeeAgorot = fee;
            row.woltPickupMarginAgorot = p.priceAgorot - food - fee;
          }
          return row;
        });
        return wrap(json({
          products,
          settings: {
            woltCommissionDeliveryPercent: deliveryPct ?? null,
            woltCommissionPickupPercent: pickupPct ?? null
          },
          demo: true,
          note: "עלויות המנה לפי מחירי קנייה לדוגמה, עד שהעסק יזין מחירים אמיתיים."
        }));
      }

      if (rest === "/settings" && req.method === "PATCH") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const patch = {};
        if (body.woltCommissionDeliveryPercent != null) {
          const n = body.woltCommissionDeliveryPercent === "" ? null : Number(body.woltCommissionDeliveryPercent);
          patch.woltCommissionDeliveryPercent = n;
        }
        if (body.woltCommissionPickupPercent != null) {
          const n = body.woltCommissionPickupPercent === "" ? null : Number(body.woltCommissionPickupPercent);
          patch.woltCommissionPickupPercent = n;
        }
        const settings = store.updateSettings(tenant.id, patch);
        return wrap(json({ settings }));
      }

      if (rest === "/dashboard" && req.method === "GET") {
        const from = url.searchParams.get("from") || jerusalemDateISO();
        const to = url.searchParams.get("to") || from;
        const orders = store.listOrders(tenant.id).filter((o) => {
          const day = orderDay(o);
          return day >= from && day <= to && o.status !== "cancelled" && o.paymentStatus !== "failed";
        });
        const byChannel = {};
        let income = 0;
        for (const o of orders) {
          const paidLike = o.paymentStatus === "paid" || o.channel === "wolt" || o.channel === "whatsapp" || o.channel === "site" || o.channel === "event" || o.channel === "manual";
          if (o.paymentStatus === "pending") continue;
          if (!paidLike && o.paymentStatus === "unpaid" && o.channel !== "whatsapp" && o.channel !== "site" && o.channel !== "event" && o.channel !== "manual") continue;
          const ch = o.channel;
          byChannel[ch] = byChannel[ch] || { count: 0, totalAgorot: 0 };
          byChannel[ch].count += 1;
          byChannel[ch].totalAgorot += o.totalAgorot;
          income += o.totalAgorot;
        }
        const expenses = store.listExpenses(tenant.id).filter((e) => e.spentOn >= from && e.spentOn <= to);
        const purchases = store.listPurchases(tenant.id).filter((p) => p.purchasedAt >= from && p.purchasedAt <= to);
        const expenseTotal = expenses.reduce((s, e) => s + e.amountAgorot, 0) + purchases.reduce((s, p) => s + p.totalAgorot, 0);
        return wrap(json({
          from,
          to,
          incomeAgorot: income,
          expenseAgorot: expenseTotal,
          netAgorot: income - expenseTotal,
          byChannel,
          expenses,
          purchases,
          orderCount: orders.length,
          note: "זהו לוח תפעולי. הנהלת החשבונות (בנק, חשבוניות ספקים, מע״מ ודוח לרו״ח) מתבצעת במאזן.",
          maazanUrl: "https://maazan.efficio.online"
        }));
      }

      if (rest === "/expenses" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!(Number(body.amountAgorot) > 0)) return wrap(json({ error: "נא למלא סכום" }, 400));
        const row = store.addExpense({
          tenantId: tenant.id,
          amountAgorot: Number(body.amountAgorot),
          category: body.category || "אחר",
          description: body.description || "",
          spentOn: body.spentOn || jerusalemDateISO(),
          demo: !!env.preview
        });
        return wrap(json({ expense: row }));
      }

      if (rest === "/export.csv" && req.method === "GET") {
        const from = url.searchParams.get("from") || jerusalemDateISO();
        const to = url.searchParams.get("to") || from;
        const orders = store.listOrders(tenant.id).filter((o) => orderDay(o) >= from && orderDay(o) <= to);
        const expenses = store.listExpenses(tenant.id).filter((e) => e.spentOn >= from && e.spentOn <= to);
        const purchases = store.listPurchases(tenant.id).filter((p) => p.purchasedAt >= from && p.purchasedAt <= to);
        const lines = [["סוג", "תאריך", "ערוץ", "תיאור", "סכום בש״ח", "דמו"].join(",")];
        const esc = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
        const ils = (a) => (Number(a) / 100).toFixed(2);
        for (const o of orders) {
          lines.push([esc("הכנסה"), esc(orderDay(o)), esc(o.channel), esc(`${o.customerName || ""} ${o.id}`), ils(o.totalAgorot), o.demo ? "כן" : ""].join(","));
        }
        for (const e of expenses) lines.push([esc("הוצאה"), esc(e.spentOn), esc(e.category), esc(e.description), ils(-e.amountAgorot), e.demo ? "כן" : ""].join(","));
        for (const p of purchases) lines.push([esc("רכישת מלאי"), esc(p.purchasedAt), esc(p.supplier), esc(p.itemId), ils(-p.totalAgorot), p.demo ? "כן" : ""].join(","));
        const csv = "\uFEFF" + lines.join("\n");
        return wrap(new Response(csv, {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="baget-hamesila-${from}-${to}.csv"`
          }
        }));
      }

      if (rest === "/quotes" && req.method === "GET") {
        return wrap(json({ quotes: store.listQuotes(tenant.id) }));
      }

      if (rest.startsWith("/quotes/") && req.method === "PATCH") {
        const id = parts[4];
        const body = JSON.parse((await readBody(req)) || "{}");
        const patch = {};
        if (body.status) patch.status = body.status;
        if (body.notes != null) patch.notes = body.notes;
        if (body.convertToOrder) {
          const q = store.getQuote(tenant.id, id);
          if (!q) return wrap(json({ error: "quote_not_found" }, 404));
          const menu = EVENT_MENUS[q.menuId] || EVENT_MENUS.custom;
          const order = store.addOrder({
            tenantId: tenant.id,
            channel: "event",
            status: "new",
            paymentStatus: "unpaid",
            fulfillment: "own_delivery",
            customerName: q.customerName,
            customerPhone: q.customerPhone,
            eventDate: q.eventDate,
            pickupAt: q.eventDate,
            guests: q.guests,
            menuId: q.menuId,
            notes: q.notes,
            items: [{ productId: "other", name: menu.name, qty: 1, unitPriceAgorot: 0, veggies: [], sauces: [], salads: "" }],
            totalAgorot: 0,
            currency: "ILS",
            demo: !!q.demo,
            sourceMeta: { fromQuote: q.id }
          });
          store.updateQuote(tenant.id, id, { status: "approved", orderId: order.id });
          return wrap(json({ quote: store.getQuote(tenant.id, id), order: publicOrder(order) }));
        }
        const quote = store.updateQuote(tenant.id, id, patch);
        if (!quote) return wrap(json({ error: "quote_not_found" }, 404));
        return wrap(json({ quote }));
      }

      if (rest === "/wolt/import" && req.method === "POST") {
        const raw = await readBody(req);
        const parsed = parseWoltCsv(raw);
        if (parsed.error) return wrap(json({ error: parsed.error }, 400));
        const imported = [];
        const skipped = [];
        for (const row of parsed.rows) {
          if (store.findOrderByWoltId(tenant.id, row.woltOrderId)) {
            skipped.push(row.woltOrderId);
            continue;
          }
          const order = store.addOrder({
            tenantId: tenant.id,
            channel: "wolt",
            status: "new",
            paymentStatus: "paid",
            fulfillment: row.fulfillment,
            customerName: row.customerName,
            customerPhone: "",
            pickupAt: row.pickupAt,
            items: row.items,
            totalAgorot: row.totalAgorot,
            currency: "ILS",
            woltOrderId: row.woltOrderId,
            sourceMeta: { via: "csv", commissionRaw: row.commissionRaw },
            demo: !!env.preview
          });
          imported.push(order.id);
        }
        return wrap(json({ ok: true, imported: imported.length, skipped: skipped.length, live: false, ids: imported }));
      }

      if (rest.startsWith("/invoices/") && req.method === "POST") {
        const orderId = parts[4];
        const order = store.getOrder(tenant.id, orderId);
        if (!order) return wrap(json({ error: "order_not_found" }, 404));
        const draft = {
          provider: "none",
          message: "המערכת אינה מפיקה חשבונית מס בעצמה. מעתיקים את הפרטים לתוכנה מורשית (מורנינג או iCount) של בעלת העסק.",
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          date: orderDay(order),
          items: order.items,
          totalAgorot: order.totalAgorot,
          totalLabel: shekel(order.totalAgorot),
          notes: order.notes
        };
        store.updateOrder(tenant.id, orderId, { invoiceReady: true });
        return wrap(json({ draft }));
      }

      return wrap(json({ error: "not_found" }, 404));
    } catch (err) {
      const status = err.status || 500;
      const message = status === 500 ? "שגיאת שרת" : err.message;
      return wrap(json({ error: message }, status));
    }
  };
}

export { text };
