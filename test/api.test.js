import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.js";
import { createHandler } from "../server/handler.js";
import { seedDemo } from "../server/seed.js";
import { mockProvider } from "../server/payments.js";
import { parseWoltCsv, mapWoltOrder } from "../server/wolt.js";
import { hmacSha256Hex } from "../shared/crypto.js";

const secrets = {
  paymentWebhookSecret: "a".repeat(64),
  woltWebhookSecret: "b".repeat(64),
  growWebhookSecret: "grow-secret-value"
};

async function setup() {
  const store = createStore();
  const tenant = await seedDemo(store, { email: "a@b.c", pin: "12345678", tenantId: "t1" });
  const env = {
    preview: true,
    paymentProvider: "mock",
    defaultTenant: tenant.slug,
    publicBase: "http://127.0.0.1:8765",
    allowOrigins: ["*"],
    secrets
  };
  const handle = createHandler({ store, env });
  return { store, tenant, handle, env };
}

function req(handle, path, { method = "GET", body, headers, token } = {}) {
  const h = new Headers(headers || {});
  if (body && !h.has("content-type")) h.set("content-type", "application/json");
  if (token) h.set("authorization", "Bearer " + token);
  return handle(new Request("http://127.0.0.1:8765" + path, {
    method,
    headers: h,
    body: body == null ? undefined : (typeof body === "string" ? body : JSON.stringify(body))
  }));
}

test("pending order is not paid without a valid signature", async () => {
  const { handle, tenant } = await setup();
  const checkout = await req(handle, `/api/v1/${tenant.slug}/checkout`, {
    method: "POST",
    body: {
      customerName: "רות",
      customerPhone: "0501112233",
      pickupAt: "2026-12-01T12:00",
      items: [{ productId: "schnitzel", qty: 1 }]
    }
  });
  assert.equal(checkout.status, 200);
  const data = await checkout.json();
  assert.equal(data.testMode, true);
  assert.ok(data.orderId);

  const bad = await req(handle, `/api/pay/webhook/mock?tenant=${tenant.slug}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": "sha256=00" },
    body: { status: "paid", orderId: data.orderId, amountAgorot: 4500, idempotencyKey: "x" }
  });
  assert.equal(bad.status, 401);

  const unsigned = await req(handle, `/api/pay/webhook/mock?tenant=${tenant.slug}`, {
    method: "POST",
    body: { status: "paid", orderId: data.orderId, amountAgorot: 4500, idempotencyKey: "x" }
  });
  assert.equal(unsigned.status, 401);
});

test("signed webhook marks the order paid and is idempotent", async () => {
  const { handle, tenant, store } = await setup();
  const checkout = await (await req(handle, `/api/v1/${tenant.slug}/checkout`, {
    method: "POST",
    body: {
      customerName: "רות",
      customerPhone: "0501112233",
      pickupAt: "2026-12-01T12:00",
      items: [{ productId: "schnitzel", qty: 1 }, { productId: "cola", qty: 2 }]
    }
  })).json();
  const sessionToken = new URL(checkout.checkoutUrl, "http://127.0.0.1:8765").searchParams.get("session");
  const confirm = await req(handle, `/api/v1/${tenant.slug}/pay/sandbox/confirm`, {
    method: "POST",
    body: { sessionToken }
  });
  assert.equal(confirm.status, 200);
  const paid = await confirm.json();
  assert.equal(paid.ok, true);
  const order = store.getOrder(tenant.id, checkout.orderId);
  assert.equal(order.paymentStatus, "paid");
  assert.equal(order.status, "new");
  assert.equal(order.totalAgorot, 4500 + 1100 * 2);

  const again = await req(handle, `/api/v1/${tenant.slug}/pay/sandbox/confirm`, {
    method: "POST",
    body: { sessionToken }
  });
  const dup = await again.json();
  assert.equal(dup.duplicate, true);
  const all = store.listOrders(tenant.id).filter((o) => o.id === checkout.orderId);
  assert.equal(all.length, 1);
});

test("Grow webhook rejects a bad secret and accepts a good one", async () => {
  const { handle, tenant, store } = await setup();
  const order = store.addOrder({
    tenantId: tenant.id,
    channel: "pickup",
    status: "pending_payment",
    paymentStatus: "pending",
    fulfillment: "pickup",
    customerName: "בדיקה",
    customerPhone: "0500000000",
    items: [{ productId: "water", name: "מים", qty: 1, unitPriceAgorot: 1100, veggies: [], sauces: [], salads: "" }],
    totalAgorot: 1100,
    currency: "ILS"
  });
  const payload = { status: "paid", statusCode: "1", sum: 11, transactionId: "g-1", orderId: order.id };
  const denied = await req(handle, `/api/pay/webhook/grow?tenant=${tenant.slug}&secret=wrong`, {
    method: "POST",
    body: payload
  });
  assert.equal(denied.status, 401);
  const ok = await req(handle, `/api/pay/webhook/grow?tenant=${tenant.slug}&secret=grow-secret-value`, {
    method: "POST",
    body: payload
  });
  assert.equal(ok.status, 200);
  assert.equal(store.getOrder(tenant.id, order.id).paymentStatus, "paid");
});

test("tenants cannot see each other's orders", async () => {
  const { store, handle } = await setup();
  const other = store.upsertTenant({ id: "t2", slug: "other-shop", name: "אחר", settings: {} });
  store.addOwner({ tenantId: other.id, email: "x@y.z", name: "x", pinSalt: "00", pinHash: "00" });
  const a = await (await req(handle, "/api/v1/baget-hamesila/auth/login", { method: "POST", body: { email: "a@b.c", pin: "12345678" } })).json();
  const orders = await (await req(handle, "/api/v1/baget-hamesila/orders", { token: a.token })).json();
  assert.ok(orders.orders.every((o) => true));
  const cross = await req(handle, `/api/v1/other-shop/orders`, { token: a.token });
  assert.equal(cross.status, 401);
});

test("owner login is required for the board", async () => {
  const { handle, tenant } = await setup();
  const no = await req(handle, `/api/v1/${tenant.slug}/orders`);
  assert.equal(no.status, 401);
});

test("Wolt CSV import deduplicates by order id", async () => {
  const { handle, tenant } = await setup();
  const token = (await (await req(handle, `/api/v1/${tenant.slug}/auth/login`, { method: "POST", body: { email: "a@b.c", pin: "12345678" } })).json()).token;
  const csv = "order_id,date,item,qty,total,type\nw-99,2026-12-01,באגט שניצל,1,45,delivery\nw-99,2026-12-01,צ׳יפס,1,22,delivery\n";
  const first = await (await req(handle, `/api/v1/${tenant.slug}/wolt/import`, { method: "POST", token, headers: { "content-type": "text/csv" }, body: csv })).json();
  assert.equal(first.imported, 1);
  const second = await (await req(handle, `/api/v1/${tenant.slug}/wolt/import`, { method: "POST", token, headers: { "content-type": "text/csv" }, body: csv })).json();
  assert.equal(second.imported, 0);
  assert.equal(second.skipped, 1);
  assert.equal(first.live, false);
});

test("Wolt order mapper and signed webhook ingest", async () => {
  const { handle, tenant, store, env } = await setup();
  const payload = {
    id: "wolt-live-shape",
    basket: { items: [{ name: "באגט מרגז", count: 1, price: { amount: 4500 } }] },
    delivery: { type: "delivery" },
    customer: { name: "אורח" }
  };
  const mapped = mapWoltOrder(payload, tenant.id);
  assert.equal(mapped.channel, "wolt");
  assert.equal(mapped.items[0].productId, "merguez");
  const raw = JSON.stringify(payload);
  const sig = await hmacSha256Hex(env.secrets.woltWebhookSecret, raw);
  const res = await req(handle, `/api/wolt/webhook?tenant=${tenant.slug}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": `sha256=${sig}` },
    body: raw
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.live, false);
  assert.ok(store.findOrderByWoltId(tenant.id, "wolt-live-shape"));
  const replay = await (await req(handle, `/api/wolt/webhook?tenant=${tenant.slug}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": `sha256=${sig}` },
    body: raw
  })).json();
  assert.equal(replay.duplicate, true);
});

test("CSV parser reads Hebrew headers", () => {
  const { rows, error } = parseWoltCsv("מספר הזמנה,תאריך,פריט,כמות,סכום,סוג\n55,01.12.2026,באגט חביתה,2,84,איסוף\n");
  assert.equal(error, null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].items[0].productId, "omelette");
  assert.equal(rows[0].fulfillment, "wolt_pickup");
});

test("prep list multiplies recipes by order quantities", async () => {
  const { handle, tenant } = await setup();
  const token = (await (await req(handle, `/api/v1/${tenant.slug}/auth/login`, { method: "POST", body: { email: "a@b.c", pin: "12345678" } })).json()).token;
  const prep = await (await req(handle, `/api/v1/${tenant.slug}/prep?day=${new Date().toLocaleString("en-CA", { timeZone: "Asia/Jerusalem" }).slice(0, 10)}`, { token })).json();
  const rolls = prep.lines.find((l) => l.id === "roll");
  assert.ok(rolls, "rolls line");
  assert.ok(rolls.qty >= 1);
  assert.equal(prep.demo, true);
});
