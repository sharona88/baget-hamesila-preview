import { hmacSha256Hex, safeEq, parseSignatureHeader, verifyHmacSignature, sha256Hex } from "../shared/crypto.js";

function header(req, name) {
  const h = req.headers;
  if (!h) return "";
  if (typeof h.get === "function") return h.get(name) || h.get(name.toLowerCase()) || "";
  return h[name] || h[name.toLowerCase()] || "";
}

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] != null && obj[k] !== "" && typeof obj[k] !== "object") return String(obj[k]).trim();
  }
  return "";
}

export function parseGrowPayload(raw, contentType = "") {
  let p = null;
  if (/json/i.test(contentType) || /^\s*[{[]/.test(raw)) {
    try { p = JSON.parse(raw); } catch { p = null; }
  }
  if (!p || typeof p !== "object") {
    p = {};
    for (const [k, v] of new URLSearchParams(raw)) p[k] = v;
  }
  if (typeof p.data === "string") {
    try { p.data = JSON.parse(p.data); } catch { /* keep string */ }
  }
  const top = { ...p };
  delete top.data;
  const d = { ...top, ...(p.data && typeof p.data === "object" ? p.data : {}) };
  return { top, d };
}

function classifyGrow(d, top) {
  const statusCode = pick(d, ["statusCode", "paymentStatus"]);
  const status = (pick(d, ["status"]) || pick(top, ["status"]) || "").toLowerCase();
  const sum = Number(pick(d, ["sum", "amount", "price", "total"]) || 0);
  if (/fail|cancel|error|decline/i.test(status) || statusCode === "2") {
    return { paid: false, reason: "not_paid", status };
  }
  if (/charg|paid|success|approved|complete|ok/i.test(status) || statusCode === "1" || statusCode === "0" || status === "") {
    if (status === "" && !statusCode && !sum) return { paid: false, reason: "unknown" };
    return { paid: true, reason: "paid", status, sum };
  }
  return { paid: false, reason: "ignored", status };
}

/** Grow-compatible: X-Grow-Secret or ?secret=, plus optional HMAC body signature. Never uses Sharon's account. */
export const growProvider = {
  id: "grow",
  async createCheckout() {
    return { ok: false, reason: "not_configured", message: "חשבון הסליקה של בעלת העסק עדיין לא חובר. בתצוגה המקדימה משתמשים בתשלום בדיקה בלבד." };
  },
  async verifyWebhook(req, raw, secrets, url) {
    const secret = secrets.growWebhookSecret || "";
    if (!secret) return { ok: false, reason: "not_configured" };
    const given = header(req, "x-grow-secret") || url.searchParams.get("secret") || "";
    if (!safeEq(given, secret)) return { ok: false, reason: "bad_secret" };
    const sig = header(req, "x-webhook-signature") || header(req, "x-grow-signature");
    if (sig && secrets.paymentWebhookSecret) {
      const good = await verifyHmacSignature(secrets.paymentWebhookSecret, raw, sig);
      if (!good) return { ok: false, reason: "bad_signature" };
    }
    const ctype = header(req, "content-type");
    const { top, d } = parseGrowPayload(raw, ctype);
    const cls = classifyGrow(d, top);
    const txId = pick(d, ["transactionId", "transactionToken", "processId", "processToken", "asmachta", "idempotencyKey"]);
    const orderId = pick(d, ["orderId", "custom", "userId", "invoiceNumber", "externalId"]);
    return {
      ok: true,
      event: {
        provider: "grow",
        paid: cls.paid,
        reason: cls.reason,
        idempotencyKey: txId || (await sha256Hex(raw)),
        orderId,
        amountAgorot: Math.round((Number(cls.sum) || 0) * 100),
        raw: d
      }
    };
  }
};

/**
 * Sandbox / mock clearing. No real card is charged and money never moves.
 * The checkout page only receives a session token. Marking an order paid
 * still goes through a signature-verified, idempotent webhook.
 */
export const mockProvider = {
  id: "mock",
  async createCheckout(order, ctx) {
    return {
      ok: true,
      mode: "sandbox",
      sessionId: ctx.sessionId,
      url: ctx.checkoutUrl
    };
  },
  async verifyWebhook(req, raw, secrets) {
    const secret = secrets.paymentWebhookSecret || "";
    if (!secret) return { ok: false, reason: "not_configured" };
    const sig = header(req, "x-webhook-signature");
    const good = await verifyHmacSignature(secret, raw, sig);
    if (!good) return { ok: false, reason: "bad_signature" };
    let body;
    try { body = JSON.parse(raw); } catch { return { ok: false, reason: "bad_json" }; }
    const status = String(body.status || body.paymentStatus || "").toLowerCase();
    const paid = status === "paid" || status === "success";
    return {
      ok: true,
      event: {
        provider: "mock",
        paid,
        reason: paid ? "paid" : "not_paid",
        idempotencyKey: String(body.idempotencyKey || body.transactionId || ""),
        orderId: String(body.orderId || ""),
        sessionId: String(body.sessionId || ""),
        amountAgorot: Number(body.amountAgorot) || 0,
        raw: body
      }
    };
  },
  async signPayload(secrets, payload) {
    const raw = JSON.stringify(payload);
    const sig = await hmacSha256Hex(secrets.paymentWebhookSecret, raw);
    return { raw, signature: `sha256=${sig}` };
  }
};

/** Pluggable stub: ready for the cousin's Tranzila terminal. Disabled until keys are set. */
export const tranzilaProvider = {
  id: "tranzila",
  async createCheckout() {
    return { ok: false, reason: "not_configured" };
  },
  async verifyWebhook(req, raw, secrets) {
    const key = secrets.tranzilaResponseHashKey || "";
    if (!key) return { ok: false, reason: "not_configured" };
    const sig = header(req, "x-webhook-signature") || header(req, "x-tranzila-signature");
    if (sig) {
      const good = await verifyHmacSignature(key, raw, sig);
      if (!good) return { ok: false, reason: "bad_signature" };
    } else {
      let body;
      try { body = JSON.parse(raw); } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
      const given = String(body.Responsechecksum || body.responsechecksum || body.checksum || "");
      const expect = await hmacSha256Hex(key, raw);
      if (!safeEq(parseSignatureHeader(given), expect) && !safeEq(given.toLowerCase(), expect)) {
        return { ok: false, reason: "bad_signature" };
      }
    }
    let body;
    try { body = JSON.parse(raw); } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
    const paid = String(body.Response || body.response || body.status || "") === "000" || /paid|success/i.test(String(body.status || ""));
    return {
      ok: true,
      event: {
        provider: "tranzila",
        paid,
        reason: paid ? "paid" : "not_paid",
        idempotencyKey: String(body.Tempref || body.transactionIndex || body.idempotencyKey || (await sha256Hex(raw))),
        orderId: String(body.orderId || body.pdesc || body.user1 || ""),
        amountAgorot: Math.round(Number(body.sum || body.amount || 0) * 100),
        raw: body
      }
    };
  }
};

/** Pluggable stub: ready for the cousin's Cardcom terminal. Disabled until keys are set. */
export const cardcomProvider = {
  id: "cardcom",
  async createCheckout() {
    return { ok: false, reason: "not_configured" };
  },
  async verifyWebhook(req, raw, secrets) {
    const key = secrets.cardcomApiKey || "";
    if (!key) return { ok: false, reason: "not_configured" };
    const sig = header(req, "x-webhook-signature") || header(req, "x-cardcom-signature");
    const good = await verifyHmacSignature(key, raw, sig);
    if (!good) return { ok: false, reason: "bad_signature" };
    let body;
    try { body = JSON.parse(raw); } catch { return { ok: false, reason: "bad_json" }; }
    const paid = String(body.ResponseCode || body.responseCode || "") === "0" || /paid|success/i.test(String(body.status || ""));
    return {
      ok: true,
      event: {
        provider: "cardcom",
        paid,
        reason: paid ? "paid" : "not_paid",
        idempotencyKey: String(body.InternalDealNumber || body.DealNumber || body.idempotencyKey || (await sha256Hex(raw))),
        orderId: String(body.ReturnValue || body.orderId || ""),
        amountAgorot: Math.round(Number(body.SumInAgorot || body.amountAgorot || (Number(body.Sum || 0) * 100))),
        raw: body
      }
    };
  }
};

export const PROVIDERS = {
  mock: mockProvider,
  grow: growProvider,
  tranzila: tranzilaProvider,
  cardcom: cardcomProvider
};

export function getProvider(id) {
  return PROVIDERS[id] || null;
}
