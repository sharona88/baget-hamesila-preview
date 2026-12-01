const cfg = window.BAGET || {};
const tenant = cfg.tenant || "baget-hamesila";
const apiBase = cfg.apiBase || "";
const TOKEN_KEY = "baget-owner-token";

const CHANNELS = {
  pickup: "איסוף בכרטיס",
  whatsapp: "וואטסאפ",
  site: "האתר",
  wolt: "וולט",
  event: "אירוע",
  manual: "ידני"
};
const STATUSES = {
  pending_payment: "ממתינה לתשלום",
  new: "חדשה",
  preparing: "בהכנה",
  ready: "מוכנה",
  out_for_delivery: "יצאה למשלוח",
  delivered: "נמסרה",
  collected: "נאספה",
  cancelled: "בוטלה"
};
const QUOTE_STATUS = { new: "חדשה", sent: "הצעה נשלחה", approved: "אושרה", cancelled: "בוטלה", fulfilled: "יצאה לפועל" };
const MENUS = { morning: "בוקר על המסילה", lunch: "צהריים במשרד", table: "שולחן המסילה", custom: "הרכבת תפריט" };
const TABS = [
  ["orders", "הזמנות"],
  ["prep", "הכנה"],
  ["stock", "מלאי"],
  ["cost", "עלויות"],
  ["money", "כסף"],
  ["events", "אירועים"],
  ["more", "עוד"]
];

const S = { tab: "orders", token: sessionStorage.getItem(TOKEN_KEY) || "", me: null, filter: "today", day: todayISO(), error: "", notice: "" };
const app = document.getElementById("app");

function authRequired() {
  return cfg.AUTH_REQUIRED !== false;
}

function adoptPreviewToken() {
  if (authRequired()) return false;
  const t = window.BAGET_PREVIEW_TOKEN;
  if (!t) return false;
  S.token = t;
  sessionStorage.setItem(TOKEN_KEY, t);
  return true;
}

function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function shekel(a) {
  const n = (Number(a) || 0) / 100;
  return "₪" + n.toLocaleString("he-IL", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function when(iso) {
  if (!iso) return "";
  const s = String(iso);
  const day = s.slice(0, 10).split("-").reverse().join(".");
  const t = s.includes("T") ? s.slice(11, 16) : "";
  return t ? `${day} · ${t}` : day;
}

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (S.token) headers.authorization = "Bearer " + S.token;
  if (opts.body && !headers["content-type"] && !(opts.body instanceof FormData) && typeof opts.body !== "string") {
    headers["content-type"] = "application/json";
  }
  const res = await fetch(apiBase + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body == null ? undefined : (typeof opts.body === "string" || opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body))
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    if (res.status === 401) {
      S.token = "";
      sessionStorage.removeItem(TOKEN_KEY);
    }
    throw new Error(data.error || "הפעולה נכשלה");
  }
  return data;
}

async function login(email, pin) {
  const data = await api(`/api/v1/${tenant}/auth/login`, { method: "POST", body: { email, pin } });
  S.token = data.token;
  sessionStorage.setItem(TOKEN_KEY, data.token);
  S.me = data;
}

function header() {
  return `<header class="top">
    <img src="../assets/logo.png" alt="">
    <div class="brand">באגט המסילה</div>
    <div class="who">${esc(S.me?.user?.name || S.me?.user?.email || "")}<br>ניהול יומי</div>
  </header>
  <nav class="tabs">${TABS.map(([id, label]) => `<button data-tab="${id}" class="${S.tab === id ? "on" : ""}">${label}</button>`).join("")}</nav>`;
}

function loginView() {
  return `<div class="page"><div class="login">
    <h1>כניסה לניהול</h1>
    <p class="lede">רק לבעלת העסק. הקוד נשמר אצל שרון בקובץ הסיסמאות, ולא מוצג כאן.</p>
    <form id="login-form">
      <label for="em">אימייל</label>
      <input id="em" name="email" type="email" dir="ltr" required autocomplete="username">
      <label for="pn">קוד כניסה</label>
      <input id="pn" name="pin" type="password" required autocomplete="current-password">
      <p class="error" id="login-err" hidden></p>
      <div class="actions"><button class="btn gold" type="submit">כניסה</button></div>
    </form>
  </div></div>`;
}

function itemLines(items) {
  return (items || []).map((i) => {
    const extras = [...(i.veggies || []), ...(i.sauces || []), i.salads].filter(Boolean).join(", ");
    return `<div>${esc(i.qty)} × ${esc(i.name)}${extras ? ` <span class="muted">(${esc(extras)})</span>` : ""}</div>`;
  }).join("");
}

function statusActions(o) {
  const next = [];
  if (o.status === "new") next.push(["preparing", "העברה להכנה"]);
  if (o.status === "preparing") next.push(["ready", "סימון כמוכנה"]);
  if (o.status === "ready" && (o.fulfillment === "pickup" || o.fulfillment === "wolt_pickup")) next.push(["collected", "נאספה"]);
  if (o.status === "ready" && (o.fulfillment === "own_delivery")) next.push(["out_for_delivery", "יצאה למשלוח"]);
  if (o.status === "out_for_delivery") next.push(["delivered", "נמסרה"]);
  if (o.fulfillment === "wolt_delivery" && o.status === "ready") next.push(["ready", "מוכן לשליח וולט"]);
  if (!["cancelled", "collected", "delivered"].includes(o.status)) next.push(["cancelled", "ביטול"]);
  return next.map(([st, label]) => `<button class="btn ghost sm" data-status="${st}" data-id="${esc(o.id)}">${label}</button>`).join("");
}

function ordersView(orders) {
  const day = S.day;
  let rows = orders;
  if (S.filter === "today") rows = rows.filter((o) => String(o.pickupAt || o.eventDate || o.createdAt).slice(0, 10) === day);
  if (S.filter === "open") rows = rows.filter((o) => !["collected", "delivered", "cancelled"].includes(o.status));
  if (["pickup", "whatsapp", "wolt", "event", "site"].includes(S.filter)) rows = rows.filter((o) => o.channel === S.filter);
  return `<div class="page">
    <h1>הזמנות</h1>
    <p class="lede">כל הערוצים במקום אחד. הזמנות וולט מגיעות מייבוא או מקליטה מוכנה — אין חיבור חי כרגע.</p>
    <div class="filters">
      ${[["today", "היום"], ["open", "פתוחות"], ["pickup", "איסוף"], ["whatsapp", "וואטסאפ"], ["wolt", "וולט"], ["event", "אירועים"]].map(([id, l]) => `<button class="btn ghost sm ${S.filter === id ? "on" : ""}" data-filter="${id}">${l}</button>`).join("")}
    </div>
    ${rows.map((o) => `<article class="card">
      <div class="row">
        <div>
          <strong>${esc(o.customerName || "ללא שם")}</strong>
          <span class="tag">${esc(CHANNELS[o.channel] || o.channel)}</span>
          ${o.demo ? `<span class="tag demo">דמו</span>` : ""}
          ${o.paymentStatus === "paid" ? `<span class="tag ok">שולם</span>` : o.paymentStatus === "pending" ? `<span class="tag warn">ממתין לתשלום</span>` : `<span class="tag">לא שולם</span>`}
        </div>
        <div>${shekel(o.totalAgorot)}</div>
      </div>
      <div class="muted">${esc(STATUSES[o.status] || o.status)} · ${esc(when(o.pickupAt || o.eventDate || o.createdAt))}</div>
      <div class="item-list">${itemLines(o.items)}</div>
      ${o.notes ? `<div class="muted">${esc(o.notes)}</div>` : ""}
      ${o.deliveryAddress ? `<div class="muted">כתובת: ${esc(o.deliveryAddress)}</div>` : ""}
      ${o.fulfillment === "wolt_delivery" ? `<div class="muted">משלוח וולט — אצלנו רק הכנה, השליח באחריות וולט.</div>` : ""}
      <div class="actions">${statusActions(o)}
        <button class="btn ghost sm" data-invoice="${esc(o.id)}">פרטים לחשבונית</button>
      </div>
    </article>`).join("") || `<p class="note">אין הזמנות בתצוגה הזו.</p>`}
  </div>`;
}

function prepView(prep) {
  return `<div class="page">
    <h1>הכנה להיום</h1>
    <p class="lede">${esc(prep.note || "")}</p>
    <p class="muted">${esc(prep.orders)} הזמנות ל־${esc((prep.day || "").split("-").reverse().join("."))}</p>
    ${prep.lines.map((l) => `<div class="card ${l.short ? "alert" : ""}">
      <div class="row"><strong>${esc(l.name)}</strong><span>${l.qty} ${esc(l.unit)}</span></div>
      <div class="muted">במלאי: ${l.onHand == null ? "לא ידוע" : l.onHand}${l.short ? " · חסר" : ""} ${l.demo ? "· דמו" : ""}</div>
    </div>`).join("") || `<p class="note">אין מה להכין להיום.</p>`}
  </div>`;
}

function stockView(data) {
  return `<div class="page">
    <h1>מלאי</h1>
    ${data.alerts.length ? `<p class="note">חסר במלאי: ${data.alerts.map((a) => a.name).join(", ")}</p>` : `<p class="lede">אין התראות חוסר כרגע.</p>`}
    <form class="card" id="buy-form">
      <h2>רכישה מספק</h2>
      <label>פריט</label>
      <select name="itemId">${data.items.map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join("")}</select>
      <div class="field-row">
        <div><label>כמות</label><input name="qty" type="number" step="0.01" min="0" required></div>
        <div><label>סכום כולל (₪)</label><input name="total" type="number" step="0.01" min="0" required></div>
      </div>
      <label>ספק</label><input name="supplier" placeholder="שם הספק">
      <div class="actions"><button class="btn gold" type="submit">הוספה למלאי</button></div>
    </form>
    ${data.items.map((i) => `<div class="card ${i.low ? "alert" : ""}">
      <div class="row"><strong>${esc(i.name)}</strong><span>${i.onHand} ${esc(i.unit)}</span></div>
      <div class="muted">התראה מתחת ל־${i.lowStockAt}${i.demo ? " · דמו" : ""}${i.lastPurchaseCostAgorot != null ? " · עלות יח׳ " + shekel(i.lastPurchaseCostAgorot) : ""}</div>
    </div>`).join("")}
  </div>`;
}

function costView(data) {
  const s = data.settings || {};
  return `<div class="page">
    <h1>עלות ורווח</h1>
    <p class="lede">${esc(data.note || "")}</p>
    <form class="card" id="comm-form">
      <h2>עמלת וולט</h2>
      <p class="muted">מזינים את האחוז מהחוזה או מדוח התשלום. לא ממציאים מספר.</p>
      <div class="field-row">
        <div><label>משלוח וולט (%)</label><input name="delivery" type="number" step="0.1" min="0" max="100" value="${s.woltCommissionDeliveryPercent ?? ""}" placeholder="לא הוזן"></div>
        <div><label>איסוף וולט (%)</label><input name="pickup" type="number" step="0.1" min="0" max="100" value="${s.woltCommissionPickupPercent ?? ""}" placeholder="לא הוזן"></div>
      </div>
      <div class="actions"><button class="btn gold" type="submit">שמירת עמלה</button></div>
    </form>
    ${data.products.filter((p) => p.kind === "baguette").map((p) => `<article class="card">
      <div class="row"><strong>${esc(p.name)}</strong><span>${shekel(p.priceAgorot)}</span></div>
      <div class="muted">עלות מנה (דמו): ${shekel(p.foodCostAgorot)} · רווח באיסוף: ${shekel(p.pickupMarginAgorot)}</div>
      <div class="muted">${p.woltDeliveryFeeAgorot != null ? "אחרי עמלת משלוח וולט: " + shekel(p.woltDeliveryMarginAgorot) : esc(p.woltDeliveryNote)}</div>
    </article>`).join("")}
  </div>`;
}

function moneyView(dash) {
  return `<div class="page">
    <h1>הכנסות והוצאות</h1>
    <p class="note">${esc(dash.note)} <a href="${esc(dash.maazanUrl)}" target="_blank" rel="noopener">מעבר למאזן</a></p>
    <div class="kpis">
      <div class="kpi"><span>הכנסות היום</span><b>${shekel(dash.incomeAgorot)}</b></div>
      <div class="kpi"><span>הוצאות</span><b>${shekel(dash.expenseAgorot)}</b></div>
      <div class="kpi"><span>הפרש</span><b>${shekel(dash.netAgorot)}</b></div>
      <div class="kpi"><span>הזמנות</span><b>${dash.orderCount}</b></div>
    </div>
    ${Object.entries(dash.byChannel || {}).map(([ch, v]) => `<div class="card"><div class="row"><span>${esc(CHANNELS[ch] || ch)}</span><strong>${v.count} · ${shekel(v.totalAgorot)}</strong></div></div>`).join("")}
    <form class="card" id="exp-form">
      <h2>הוצאה חדשה</h2>
      <div class="field-row">
        <div><label>סכום (₪)</label><input name="amount" type="number" step="0.01" min="0" required></div>
        <div><label>קטגוריה</label><input name="category" placeholder="למשל שכירות, גז"></div>
      </div>
      <label>תיאור</label><input name="description">
      <div class="actions"><button class="btn gold" type="submit">שמירה</button></div>
    </form>
    <div class="actions">
      <a class="btn ghost" id="export-link" href="#">ייצוא CSV</a>
    </div>
  </div>`;
}

function eventsView(quotes) {
  return `<div class="page">
    <h1>הצעות לאירועים</h1>
    <p class="lede">בקשות מהאתר. אחרי אישור אפשר להעביר ללוח ההזמנות.</p>
    ${quotes.map((q) => `<article class="card">
      <div class="row"><strong>${esc(q.customerName || "ללא שם")}</strong><span class="tag">${esc(QUOTE_STATUS[q.status] || q.status)}</span></div>
      <div class="muted">${esc(MENUS[q.menuId] || q.menuId)} · ${q.guests || "?"} אורחים · ${esc((q.eventDate || "").split("-").reverse().join("."))}${q.source ? " · מקור: " + esc(q.source) : ""}${q.demo ? " · דמו" : ""}</div>
      ${q.notes ? `<div class="muted">${esc(q.notes)}</div>` : ""}
      <div class="actions">
        ${q.status === "new" ? `<button class="btn ghost sm" data-quote-status="sent" data-qid="${esc(q.id)}">סומן כהצעה שנשלחה</button>` : ""}
        ${q.status !== "approved" && q.status !== "cancelled" ? `<button class="btn gold sm" data-convert="${esc(q.id)}">העברה להזמנה</button>` : ""}
        ${q.status !== "cancelled" && q.status !== "approved" ? `<button class="btn ghost sm" data-quote-status="cancelled" data-qid="${esc(q.id)}">ביטול</button>` : ""}
      </div>
    </article>`).join("") || `<p class="note">אין בקשות כרגע.</p>`}
  </div>`;
}

function moreView() {
  return `<div class="page">
    <h1>עוד</h1>
    <div class="card">
      <h2>ייבוא דוח וולט</h2>
      <p class="muted">אין חיבור חי לוולט. מורידים דוח מהפורטל ומעלים כאן. שורות עם אותו מספר הזמנה לא ייכנסו פעמיים.</p>
      <input type="file" id="wolt-file" accept=".csv,text/csv">
      <p id="wolt-res" class="muted"></p>
    </div>
    <div class="card">
      <h2>חשבוניות</h2>
      <p class="muted">המערכת לא מפיקה חשבונית מס. מתוך הזמנה בלוח לוחצים «פרטים לחשבונית» ומעתיקים לתוכנה מורשית של בעלת העסק (מורנינג או iCount). חשבון הסליקה יחובר מאוחר יותר על שמה, לא על שם שרון.</p>
    </div>
    ${cfg.mode === "browser" ? `<div class="card"><h2>איפוס נתוני הדמו</h2><p class="muted">מוחק את ההזמנות שנוצרו בדפדפן הזה ומחזיר את נתוני הדוגמה.</p><button class="btn ghost" id="reset-demo">איפוס תצוגה</button></div>` : ""}
    ${authRequired() ? `<div class="actions"><button class="btn ghost" id="logout">יציאה</button></div>` : ""}
  </div>`;
}

async function render() {
  if (!authRequired()) adoptPreviewToken();
  if (!S.token) {
    app.innerHTML = loginView();
    app.querySelector("#login-form").onsubmit = async (e) => {
      e.preventDefault();
      const err = app.querySelector("#login-err");
      err.hidden = true;
      try {
        await login(e.target.email.value, e.target.pin.value);
        await render();
      } catch (x) {
        err.textContent = x.message;
        err.hidden = false;
      }
    };
    return;
  }
  try {
    if (!S.me) S.me = await api(`/api/v1/${tenant}/auth/me`);
  } catch {
    S.me = null;
    if (!authRequired() && adoptPreviewToken()) {
      try {
        S.me = await api(`/api/v1/${tenant}/auth/me`);
      } catch { /* fall through to login */ }
    }
    if (!S.me) {
      app.innerHTML = loginView();
      return render();
    }
  }

  let body = "";
  if (S.tab === "orders") body = ordersView((await api(`/api/v1/${tenant}/orders`)).orders);
  if (S.tab === "prep") body = prepView(await api(`/api/v1/${tenant}/prep?day=${S.day}`));
  if (S.tab === "stock") body = stockView(await api(`/api/v1/${tenant}/inventory`));
  if (S.tab === "cost") body = costView(await api(`/api/v1/${tenant}/costing`));
  if (S.tab === "money") body = moneyView(await api(`/api/v1/${tenant}/dashboard?from=${S.day}&to=${S.day}`));
  if (S.tab === "events") body = eventsView((await api(`/api/v1/${tenant}/quotes`)).quotes);
  if (S.tab === "more") body = moreView();

  app.innerHTML = header() + body;
  app.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; render(); });
  app.querySelectorAll("[data-filter]").forEach((b) => b.onclick = () => { S.filter = b.dataset.filter; render(); });
  app.querySelectorAll("[data-status]").forEach((b) => b.onclick = async () => {
    await api(`/api/v1/${tenant}/orders/${b.dataset.id}`, { method: "PATCH", body: { status: b.dataset.status } });
    await render();
  });
  app.querySelectorAll("[data-invoice]").forEach((b) => b.onclick = async () => {
    const d = await api(`/api/v1/${tenant}/invoices/${b.dataset.invoice}`, { method: "POST" });
    const text = [d.draft.message, d.draft.customerName, d.draft.customerPhone, d.draft.date, d.draft.totalLabel, ...(d.draft.items || []).map((i) => `${i.qty} × ${i.name}`)].join("\n");
    try { await navigator.clipboard.writeText(text); alert("הפרטים הועתקו. מדביקים אותם בתוכנה המורשית."); }
    catch { alert(text); }
  });
  const buy = app.querySelector("#buy-form");
  if (buy) buy.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    await api(`/api/v1/${tenant}/inventory`, {
      method: "POST",
      body: { purchase: { itemId: f.itemId.value, qty: Number(f.qty.value), totalAgorot: Math.round(Number(f.total.value) * 100), supplier: f.supplier.value } }
    });
    await render();
  };
  const comm = app.querySelector("#comm-form");
  if (comm) comm.onsubmit = async (e) => {
    e.preventDefault();
    await api(`/api/v1/${tenant}/settings`, {
      method: "PATCH",
      body: {
        woltCommissionDeliveryPercent: e.target.delivery.value,
        woltCommissionPickupPercent: e.target.pickup.value
      }
    });
    await render();
  };
  const exp = app.querySelector("#exp-form");
  if (exp) exp.onsubmit = async (e) => {
    e.preventDefault();
    await api(`/api/v1/${tenant}/expenses`, {
      method: "POST",
      body: { amountAgorot: Math.round(Number(e.target.amount.value) * 100), category: e.target.category.value, description: e.target.description.value }
    });
    await render();
  };
  const ex = app.querySelector("#export-link");
  if (ex) ex.onclick = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/api/v1/${tenant}/export.csv?from=${S.day}&to=${S.day}`, { headers: { authorization: "Bearer " + S.token } });
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `baget-${S.day}.csv`;
    a.click();
  };
  app.querySelectorAll("[data-quote-status]").forEach((b) => b.onclick = async () => {
    await api(`/api/v1/${tenant}/quotes/${b.dataset.qid}`, { method: "PATCH", body: { status: b.dataset.quoteStatus } });
    await render();
  });
  app.querySelectorAll("[data-convert]").forEach((b) => b.onclick = async () => {
    await api(`/api/v1/${tenant}/quotes/${b.dataset.convert}`, { method: "PATCH", body: { convertToOrder: true } });
    S.tab = "orders";
    await render();
  });
  const wf = app.querySelector("#wolt-file");
  if (wf) wf.onchange = async () => {
    const file = wf.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const r = await api(`/api/v1/${tenant}/wolt/import`, { method: "POST", headers: { "content-type": "text/csv" }, body: text });
      app.querySelector("#wolt-res").textContent = `נקלטו ${r.imported} הזמנות, ${r.skipped} כבר היו במערכת. אין חיבור חי.`;
    } catch (x) {
      app.querySelector("#wolt-res").textContent = x.message;
    }
  };
  const reset = app.querySelector("#reset-demo");
  if (reset) reset.onclick = () => { if (window.BAGET_PREVIEW_RESET) window.BAGET_PREVIEW_RESET(); };
  const logout = app.querySelector("#logout");
  if (logout) logout.onclick = async () => {
    try { await api(`/api/v1/${tenant}/auth/logout`, { method: "POST" }); } catch {}
    S.token = "";
    S.me = null;
    sessionStorage.removeItem(TOKEN_KEY);
    await render();
  };
}

render();
