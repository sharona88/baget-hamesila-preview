import { randomToken, hashToken } from "../shared/crypto.js";

function nowIso() {
  return new Date().toISOString();
}

function clone(v) {
  return structuredClone(v);
}

function byTenant(arr, tenantId) {
  return arr.filter((x) => x.tenantId === tenantId);
}

export function createStore() {
  const db = {
    tenants: [],
    owners: [],
    sessions: [],
    inventory: [],
    purchases: [],
    orders: [],
    quotes: [],
    expenses: [],
    webhookEvents: [],
    paymentSessions: []
  };

  function requireTenant(tenantId) {
    const t = db.tenants.find((x) => x.id === tenantId || x.slug === tenantId);
    if (!t) throw Object.assign(new Error("tenant not found"), { status: 404 });
    return t;
  }

  function add(list, row) {
    list.push(row);
    return clone(row);
  }

  const api = {
    _db: db,
    toJSON() {
      return clone(db);
    },
    fromJSON(data) {
      for (const k of Object.keys(db)) db[k] = clone(data[k] || []);
    },

    upsertTenant(row) {
      const existing = db.tenants.find((t) => t.id === row.id || t.slug === row.slug);
      if (existing) {
        Object.assign(existing, row);
        return clone(existing);
      }
      if (!row.id) row.id = randomToken(16);
      if (!row.settings) row.settings = {};
      db.tenants.push(row);
      return clone(row);
    },
    getTenantBySlug(slug) {
      return clone(db.tenants.find((t) => t.slug === slug) || null);
    },
    getTenant(id) {
      return clone(db.tenants.find((t) => t.id === id) || null);
    },
    updateSettings(tenantId, patch) {
      const t = requireTenant(tenantId);
      t.settings = { ...t.settings, ...patch };
      return clone(t.settings);
    },

    addOwner(row) {
      if (!row.id) row.id = randomToken(16);
      return add(db.owners, row);
    },
    findOwner(tenantId, email) {
      const e = String(email || "").trim().toLowerCase();
      return clone(db.owners.find((o) => o.tenantId === tenantId && o.email === e) || null);
    },

    async createSession(tenantId, userId, ttlHours = 12) {
      const token = randomToken(32);
      const row = {
        id: randomToken(16),
        tenantId,
        userId,
        tokenHash: await hashToken(token),
        expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000).toISOString()
      };
      db.sessions.push(row);
      return { token, session: clone(row) };
    },
    async getSession(token) {
      if (!token) return null;
      const hash = await hashToken(token);
      const row = db.sessions.find((s) => s.tokenHash === hash);
      if (!row) return null;
      if (new Date(row.expiresAt).getTime() < Date.now()) return null;
      const owner = db.owners.find((o) => o.id === row.userId);
      const tenant = db.tenants.find((t) => t.id === row.tenantId);
      return { session: clone(row), owner: owner ? clone(owner) : null, tenant: tenant ? clone(tenant) : null };
    },
    async deleteSession(token) {
      const hash = await hashToken(token);
      const i = db.sessions.findIndex((s) => s.tokenHash === hash);
      if (i >= 0) db.sessions.splice(i, 1);
    },

    listInventory(tenantId) {
      return clone(byTenant(db.inventory, tenantId));
    },
    upsertInventory(row) {
      const i = db.inventory.findIndex((x) => x.tenantId === row.tenantId && x.id === row.id);
      if (i >= 0) {
        db.inventory[i] = { ...db.inventory[i], ...row };
        return clone(db.inventory[i]);
      }
      return add(db.inventory, row);
    },
    adjustInventory(tenantId, itemId, delta) {
      const row = db.inventory.find((x) => x.tenantId === tenantId && x.id === itemId);
      if (!row) return null;
      row.onHand = Math.round((Number(row.onHand) + Number(delta)) * 1000) / 1000;
      return clone(row);
    },
    setInventoryCost(tenantId, itemId, costAgorot) {
      const row = db.inventory.find((x) => x.tenantId === tenantId && x.id === itemId);
      if (!row) return null;
      row.lastPurchaseCostAgorot = costAgorot;
      return clone(row);
    },
    addPurchase(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      return add(db.purchases, row);
    },
    listPurchases(tenantId) {
      return clone(byTenant(db.purchases, tenantId));
    },

    addOrder(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      row.updatedAt = row.createdAt;
      if (!row.stockDeducted) row.stockDeducted = false;
      return add(db.orders, row);
    },
    getOrder(tenantId, id) {
      return clone(db.orders.find((o) => o.tenantId === tenantId && o.id === id) || null);
    },
    listOrders(tenantId, filter = {}) {
      let rows = byTenant(db.orders, tenantId);
      if (filter.channel) rows = rows.filter((o) => o.channel === filter.channel);
      if (filter.status) rows = rows.filter((o) => o.status === filter.status);
      if (filter.day) {
        rows = rows.filter((o) => {
          const at = o.pickupAt || o.eventDate || o.createdAt;
          return String(at).slice(0, 10) === filter.day;
        });
      }
      rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return clone(rows);
    },
    findOrderByWoltId(tenantId, woltOrderId) {
      if (!woltOrderId) return null;
      return clone(db.orders.find((o) => o.tenantId === tenantId && o.woltOrderId === woltOrderId) || null);
    },
    updateOrder(tenantId, id, patch) {
      const row = db.orders.find((o) => o.tenantId === tenantId && o.id === id);
      if (!row) return null;
      Object.assign(row, patch, { updatedAt: nowIso() });
      return clone(row);
    },

    addQuote(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      return add(db.quotes, row);
    },
    listQuotes(tenantId) {
      const rows = byTenant(db.quotes, tenantId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return clone(rows);
    },
    getQuote(tenantId, id) {
      return clone(db.quotes.find((q) => q.tenantId === tenantId && q.id === id) || null);
    },
    updateQuote(tenantId, id, patch) {
      const row = db.quotes.find((q) => q.tenantId === tenantId && q.id === id);
      if (!row) return null;
      Object.assign(row, patch, { updatedAt: nowIso() });
      return clone(row);
    },

    addExpense(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      return add(db.expenses, row);
    },
    listExpenses(tenantId) {
      return clone(byTenant(db.expenses, tenantId));
    },

    addPaymentSession(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      return add(db.paymentSessions, row);
    },
    findPaymentSessionByHash(tenantId, tokenHash) {
      return clone(
        db.paymentSessions.find((s) => s.tenantId === tenantId && s.tokenHash === tokenHash) || null
      );
    },
    getPaymentSession(tenantId, id) {
      return clone(db.paymentSessions.find((s) => s.tenantId === tenantId && s.id === id) || null);
    },
    updatePaymentSession(tenantId, id, patch) {
      const row = db.paymentSessions.find((s) => s.tenantId === tenantId && s.id === id);
      if (!row) return null;
      Object.assign(row, patch);
      return clone(row);
    },

    findWebhook(tenantId, provider, key) {
      return clone(
        db.webhookEvents.find(
          (e) => e.tenantId === tenantId && e.provider === provider && e.idempotencyKey === key
        ) || null
      );
    },
    addWebhook(row) {
      if (!row.id) row.id = randomToken(16);
      if (!row.createdAt) row.createdAt = nowIso();
      const exists = db.webhookEvents.find(
        (e) => e.tenantId === row.tenantId && e.provider === row.provider && e.idempotencyKey === row.idempotencyKey
      );
      if (exists) return { duplicate: true, event: clone(exists) };
      db.webhookEvents.push(row);
      return { duplicate: false, event: clone(row) };
    }
  };

  return api;
}
