(() => {
  "use strict";

  const WHATSAPP_NUMBER = "972528853131";
  const VEGETABLES = ["עגבניה", "חמוצים", "מלפפון ירוק", "שיפקה"];
  const SAUCES = ["חרדל", "קטשופ", "מיונז שום", "ברבקיו"];

  const MENU = {
    baguettes: [
      { id: "omelette", name: "באגט חביתה", price: 42, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-omelette.jpg", popular: false, custom: true },
      { id: "shakshuka", name: "באגט שקשוקה", price: 42, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-shakshuka.jpg", popular: false, custom: true },
      { id: "chicken", name: "באגט מרינדה עוף", price: 42, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-chicken.jpg", popular: true, custom: true },
      { id: "schnitzel", name: "באגט שניצל", price: 45, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-schnitzel.jpg", popular: true, custom: true },
      { id: "chicken-sausage", name: "באגט נקנקיות עוף", price: 42, desc: "בחרו ירקות, סלטים ורטבים", img: null, popular: false, custom: true },
      { id: "merguez", name: "באגט מרגז", price: 45, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-merguez.jpg", popular: false, custom: true },
      { id: "omelette-sausage", name: "באגט חביתה עם נקנקיות", price: 45, desc: "בחרו ירקות, סלטים ורטבים", img: "assets/baguette-omelette-sausage.jpg", popular: false, custom: true }
    ],
    sides: [
      { id: "fries", name: "צ׳יפס", price: 22, desc: "", img: "assets/sides-fries.jpg", popular: true, custom: false, contain: false },
      { id: "cigars", name: "סיגרים", price: 22, desc: "", img: "assets/sides-cigars.jpg", popular: false, custom: false, contain: true },
      { id: "kubbeh", name: "קובה נבולסייה", price: 22, desc: "", img: "assets/sides-kubbeh.jpg", popular: false, custom: false, contain: true },
      { id: "pastels", name: "פסטלים", price: 22, desc: "", img: "assets/sides-pastels.jpg", popular: false, custom: false, contain: true },
      { id: "onion-rings", name: "טבעות בצל", price: 22, desc: "", img: null, popular: false, custom: false },
      { id: "potato-balls", name: "כדור פירה", price: 22, desc: "", img: null, popular: false, custom: false }
    ],
    drinks: [
      { id: "cola", name: "פחית קולה", price: 11, desc: "0.33 ל׳", popular: true },
      { id: "cola-zero", name: "פחית קולה זירו", price: 11, desc: "0.33 ל׳", popular: true },
      { id: "water", name: "מים מינרלים נביעות", price: 11, desc: "0.5 ל׳" },
      { id: "soda", name: "סודה נורדיק", price: 11, desc: "0.25 ל׳" },
      { id: "tropi-grape", name: "תפוזינה ענבים — זכוכית", price: 11, desc: "0.33 ל׳" },
      { id: "tropi-orange", name: "תפוזינה תפוזים — זכוכית", price: 11, desc: "0.33 ל׳" },
      { id: "cola-bottle", name: "קוקה קולה — בקבוק גדול", price: 18, desc: "1.5 ל׳" }
    ]
  };

  const ALL_ITEMS = [...MENU.baguettes, ...MENU.sides, ...MENU.drinks];
  const byId = Object.fromEntries(ALL_ITEMS.map((item) => [item.id, item]));

  const GALLERY = [
    { src: "assets/spread.jpg", alt: "באגטים, צ׳יפס ורטבים על השולחן" },
    { src: "assets/baguette-omelette.jpg", alt: "באגט חביתה עם עגבנייה, מלפפון וחמוצים" },
    { src: "assets/baguette-shakshuka.jpg", alt: "באגט שקשוקה" },
    { src: "assets/baguette-chicken.jpg", alt: "באגט מרינדה עוף" },
    { src: "assets/baguette-schnitzel.jpg", alt: "באגט שניצל" },
    { src: "assets/baguette-merguez.jpg", alt: "באגט מרגז" },
    { src: "assets/sides-fries.jpg", alt: "צ׳יפס" },
    { src: "assets/event-1.jpg", alt: "שולחן אירוח בחצר" }
  ];

  const EVENT_QUOTES = {
    morning: {
      label: "בוקר על המסילה",
      offer: "אירוע בוקר",
      selected: "תפריט נבחר: בוקר על המסילה",
      submit: "הצעת מחיר לאירוע בוקר"
    },
    lunch: {
      label: "צהריים במשרד",
      offer: "ארוחת צוות",
      selected: "תפריט נבחר: צהריים במשרד",
      submit: "הצעת מחיר לארוחת צוות"
    },
    table: {
      label: "שולחן המסילה",
      offer: "שולחן המסילה",
      selected: "תפריט נבחר: שולחן המסילה",
      submit: "הצעת מחיר לשולחן המסילה"
    },
    custom: {
      label: "הרכבת תפריט",
      offer: "",
      selected: "נעזור לכם להרכיב תפריט",
      submit: "שליחה בוואטסאפ"
    }
  };

  /** @type {{id:string, qty:number, veggies:string[], sauces:string[], salads:string, uid:string}[]} */
  let cart = [];
  let pendingItem = null;


  const TENANT = (window.BAGET && window.BAGET.tenant) || "baget-hamesila";
  const API_BASE = (window.BAGET && window.BAGET.apiBase) || "";

  function publicSrc() {
    try { return new URLSearchParams(location.search).get("src") || ""; } catch { return ""; }
  }

  function cartItems() {
    return cart.map((line) => {
      const item = byId[line.id];
      return {
        productId: line.id,
        name: item ? item.name : line.id,
        qty: line.qty,
        unitPriceAgorot: item ? Math.round(item.price * 100) : 0,
        veggies: line.veggies || [],
        sauces: line.sauces || [],
        salads: line.salads || ""
      };
    });
  }

  async function apiPost(path, body) {
    const res = await fetch(API_BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "השליחה נכשלה");
    return data;
  }


  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function shekel(n) {
    return `₪${n}`;
  }

  function uniqueId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function renderCards(items, mount, { containDefault = false } = {}) {
    mount.innerHTML = items.map((item) => {
      const photo = item.img
        ? `<div class="card-photo${item.contain ? " contain" : ""}"><img src="${item.img}" alt="${item.name}" width="720" height="405" loading="lazy"></div>`
        : "";
      const popular = item.popular ? `<span class="popular">פופולרי</span>` : "";
      const desc = item.desc ? `<p class="note">${item.desc}</p>` : "";
      return `<article class="card">
        ${photo}
        <div class="card-body">
          ${popular}
          <div class="card-top">
            <h3>${item.name}</h3>
            <span class="price">${shekel(item.price)}</span>
          </div>
          ${desc}
          <button type="button" class="btn" data-add="${item.id}">הוספה לאיסוף</button>
        </div>
      </article>`;
    }).join("");
  }

  function renderDrinks(mount) {
    mount.innerHTML = MENU.drinks.map((item) => `
      <div class="drink-row">
        <div>
          <strong>${item.name}</strong>
          ${item.popular ? ` <span class="popular">פופולרי</span>` : ""}
        </div>
        <div class="drink-meta">
          <span class="qty">${item.desc}</span>
          <span class="price">${shekel(item.price)}</span>
          <button type="button" class="btn" data-add="${item.id}" style="min-height:40px;padding:6px 12px">הוספה</button>
        </div>
      </div>
    `).join("");
  }

  function renderGallery() {
    const grid = $("#gallery-grid");
    grid.innerHTML = GALLERY.map((g, i) => `
      <button type="button" data-gallery="${i}" aria-label="${g.alt}">
        <img src="${g.src}" alt="${g.alt}" loading="lazy">
      </button>
    `).join("");
  }

  function lineKeyEqual(a, b) {
    return a.id === b.id
      && (a.veggies || []).slice().sort().join() === (b.veggies || []).slice().sort().join()
      && (a.sauces || []).slice().sort().join() === (b.sauces || []).slice().sort().join()
      && (a.salads || "") === (b.salads || "");
  }

  function addToCart(line) {
    const existing = cart.find((c) => lineKeyEqual(c, line));
    if (existing) existing.qty += line.qty;
    else cart.push({ ...line, uid: uniqueId() });
    renderCart();
  }

  function cartCount() {
    return cart.reduce((s, l) => s + l.qty, 0);
  }

  function cartTotal() {
    return cart.reduce((s, l) => s + byId[l.id].price * l.qty, 0);
  }

  function renderCart() {
    const lines = $("#cart-lines");
    const empty = $("#cart-empty");
    const total = $("#cart-total");
    const bar = $("#cart-bar");
    if (!cart.length) {
      empty.hidden = false;
      lines.innerHTML = "";
      total.hidden = true;
      bar.hidden = true;
      bar.classList.remove("show");
      document.body.classList.remove("has-cart-bar");
      return;
    }
    empty.hidden = true;
    total.hidden = false;
    total.querySelector("[data-total]").textContent = shekel(cartTotal());
    lines.innerHTML = cart.map((line) => {
      const item = byId[line.id];
      const extras = [
        ...(line.veggies || []),
        ...(line.sauces || []),
        line.salads ? `סלטים: ${line.salads}` : ""
      ].filter(Boolean).join(" · ");
      return `<div class="cart-item" data-uid="${line.uid}">
        <div>
          <h4>${item.name}</h4>
          ${extras ? `<div class="extras">${extras}</div>` : ""}
          <div class="price">${shekel(item.price * line.qty)}</div>
        </div>
        <div class="stepper">
          <button type="button" data-dec="${line.uid}" aria-label="הורדה">−</button>
          <span>${line.qty}</span>
          <button type="button" data-inc="${line.uid}" aria-label="הוספה">+</button>
        </div>
      </div>`;
    }).join("");
    const n = cartCount();
    $("#bar-count").textContent = n === 1 ? "פריט אחד" : `${n} פריטים`;
    $("#bar-total").textContent = shekel(cartTotal());
    bar.hidden = false;
    bar.classList.add("show");
    document.body.classList.add("has-cart-bar");
  }

  function changeQty(uid, delta) {
    const line = cart.find((c) => c.uid === uid);
    if (!line) return;
    line.qty += delta;
    if (line.qty <= 0) cart = cart.filter((c) => c.uid !== uid);
    renderCart();
  }

  /* Customize sheet */
  const sheet = $("#sheet");
  const backdrop = $("#sheet-backdrop");

  function openSheet(item) {
    pendingItem = item;
    $("#sheet-title").textContent = item.name;
    $("#sheet-desc").textContent = `${shekel(item.price)} · בחרו ירקות, סלטים ורטבים`;
    $("#sheet-body").innerHTML = `
      <fieldset class="option-group">
        <legend>ירקות</legend>
        <div class="chips">
          ${VEGETABLES.map((v) => `<label class="chip"><input type="checkbox" name="veg" value="${v}"><span>${v}</span></label>`).join("")}
        </div>
      </fieldset>
      <fieldset class="option-group">
        <legend>רטבים בתוך הבגט</legend>
        <div class="chips">
          ${SAUCES.map((v) => `<label class="chip"><input type="checkbox" name="sauce" value="${v}"><span>${v}</span></label>`).join("")}
        </div>
      </fieldset>
      <div class="field">
        <label for="sheet-salads">סלטים</label>
        <input id="sheet-salads" type="text" placeholder="הוסיפו סלט אם בא לכם">
      </div>
    `;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.classList.add("open");
    backdrop.classList.add("open");
    $("#sheet-add").focus();
  }

  function closeSheet() {
    pendingItem = null;
    sheet.classList.remove("open");
    backdrop.classList.remove("open");
    sheet.hidden = true;
    backdrop.hidden = true;
  }

  function requestAdd(id) {
    const item = byId[id];
    if (!item) return;
    if (item.custom) openSheet(item);
    else addToCart({ id, qty: 1, veggies: [], sauces: [], salads: "" });
  }

  /* Hours */
  function jerusalemNow() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jerusalem",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { weekday: map[get("weekday")], hour: Number(get("hour")), minute: Number(get("minute")) };
  }

  function isOpen(now = jerusalemNow()) {
    if (now.weekday === 5 || now.weekday === 6) return false;
    const mins = now.hour * 60 + now.minute;
    return mins >= 9 * 60 && mins < 22 * 60;
  }

  function updateOpenBadge() {
    const open = isOpen();
    $("#open-badge").hidden = !open;
    $("#closed-badge").hidden = open;
  }

  /* WhatsApp + optional ?src= / utm_source tracking (plain text in the message) */
  function leadSource() {
    const params = new URLSearchParams(location.search);
    const raw = params.get("src") || params.get("utm_source") || "";
    return String(raw).trim().slice(0, 40).replace(/[^\w.\-:\u0590-\u05FF]/g, "");
  }

  function waUrl(text) {
    const src = leadSource();
    const body = src ? `${text}\n\nמקור: ${src}` : text;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(body)}`;
  }

  function formatPickupTime(value) {
    if (!value) return "";
    const [date, time] = value.split("T");
    const [y, m, d] = date.split("-");
    return `${d}.${m}.${y} בשעה ${time}`;
  }

  function weekdayOfLocalInput(value) {
    // datetime-local is treated as Jerusalem wall time, not the browser zone
    if (!value) return null;
    const [date] = value.split("T");
    const [y, m, d] = date.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  }

  function timeParts(value) {
    if (!value || !value.includes("T")) return null;
    const time = value.split("T")[1];
    const [h, min] = time.split(":").map(Number);
    return { h, min };
  }

  function validPickupSlot(value) {
    const day = weekdayOfLocalInput(value);
    if (day === 5 || day === 6) return "המקום סגור בשישי ובשבת. בחרו יום בין ראשון לחמישי.";
    const t = timeParts(value);
    if (!t) return "בחרו שעת איסוף.";
    const mins = t.h * 60 + t.min;
    if (mins < 9 * 60 || mins > 22 * 60) return "שעת האיסוף היא בין 9:00 ל־22:00.";
    return "";
  }

  function validPhone(value) {
    const digits = (value || "").replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 13) return false;
    return true;
  }

  function buildPickupMessage(form) {
    const name = form.name.value.trim();
    const phone = form.phone.value.trim();
    const when = formatPickupTime(form.time.value);
    const notes = form.notes.value.trim();
    const lines = cart.map((line) => {
      const item = byId[line.id];
      const extras = [
        ...(line.veggies || []),
        ...(line.sauces || []),
        line.salads ? `סלטים: ${line.salads}` : ""
      ].filter(Boolean);
      const extra = extras.length ? ` (${extras.join(", ")})` : "";
      return `• ${line.qty} × ${item.name}${extra} — ${shekel(item.price * line.qty)}`;
    });
    return [
      "הזמנת איסוף — באגט המסילה",
      `שם: ${name}`,
      `טלפון: ${phone}`,
      `שעת איסוף: ${when}`,
      "",
      "פריטים:",
      ...lines,
      "",
      `סה״כ: ${shekel(cartTotal())}`,
      notes ? `הערות: ${notes}` : "",
      "",
      "איסוף מבית לחם 34, ירושלים"
    ].filter((x, i, arr) => !(x === "" && arr[i - 1] === "")).join("\n");
  }

  function formatEventDate(value) {
    if (!value) return "";
    const [y, m, d] = value.split("-");
    return `${d}.${m}.${y}`;
  }

  function guestsPhrase(n) {
    const count = Number(n);
    if (count === 1) return "לאורח אחד";
    return `ל־${count} אנשים`;
  }

  function buildEventMessage(menuId, dateValue, guestsValue) {
    const meta = EVENT_QUOTES[menuId] || EVENT_QUOTES.custom;
    const when = formatEventDate(dateValue);
    const who = guestsPhrase(guestsValue);
    if (menuId === "custom") {
      return `היי, אשמח שתעזרו לי להרכיב תפריט ${who} ב־${when}.`;
    }
    return `היי, אשמח להצעה ל${meta.offer} ${who} ב־${when}.`;
  }

  function selectEventMenu(id, { scroll = true } = {}) {
    const meta = EVENT_QUOTES[id];
    if (!meta) return;
    const input = $("#event-menu");
    if (input) input.value = id;
    $$(".event-card").forEach((card) => {
      card.classList.toggle("is-selected", card.dataset.event === id);
    });
    const selected = $("#quote-selected");
    if (selected) selected.textContent = meta.selected;
    const submit = $("#event-submit");
    if (submit) submit.textContent = meta.submit || "שליחה בוואטסאפ";
    if (scroll) {
      const form = $("#event-form");
      if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function eventFieldsFilled() {
    const form = $("#event-form");
    if (!form) return false;
    const guests = Number(form.guests.value);
    return Boolean(form.date.value && guests >= 1);
  }

  function setupEventQuote() {
    const form = $("#event-form");
    if (!form) return;

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quote]");
      if (!btn) return;
      const id = btn.dataset.quote;
      selectEventMenu(id, { scroll: !eventFieldsFilled() });
      if (eventFieldsFilled()) {
        form.requestSubmit();
        return;
      }
      const date = $("#event-date");
      const guests = $("#event-guests");
      (date && !date.value ? date : guests).focus();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#event-error");
      const ok = $("#event-success");
      err.classList.remove("show");
      ok.classList.remove("show");
      const menuId = $("#event-menu").value;
      if (!menuId || !EVENT_QUOTES[menuId]) {
        err.textContent = "בחרו תפריט, או לחצו על עזרו לי להרכיב תפריט.";
        err.classList.add("show");
        return;
      }
      if (!form.date.value || Number(form.guests.value) < 1) {
        err.textContent = "נא למלא תאריך ומספר סועדים משוער.";
        err.classList.add("show");
        return;
      }
      const url = waUrl(buildEventMessage(menuId, form.date.value, form.guests.value));
      try {
        await apiPost("/api/v1/" + TENANT + "/quotes", {
          menuId,
          eventDate: form.date.value,
          guests: Number(form.guests.value),
          src: publicSrc()
        });
      } catch (ex) { /* WhatsApp still goes out */ }
      ok.classList.add("show");
      window.open(url, "_blank", "noopener");
    });

    const hashMap = { "event-morning": "morning", "event-lunch": "lunch", "event-table": "table" };
    function applyEventHash() {
      const key = location.hash.replace("#", "");
      if (hashMap[key]) selectEventMenu(hashMap[key], { scroll: true });
    }
    applyEventHash();
    window.addEventListener("hashchange", applyEventHash);
  }

  /* Nav / tabs / lightbox */
  function setupNav() {
    const toggle = $(".nav-toggle");
    const nav = $("#site-nav");
    toggle.addEventListener("click", () => {
      const open = !nav.classList.contains("open");
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function setupTabs() {
    const tabs = $$(".menu-tabs [role='tab']");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
        $$(".menu-panel").forEach((panel) => {
          const on = panel.id === tab.getAttribute("aria-controls");
          panel.classList.toggle("active", on);
          panel.hidden = !on;
        });
      });
    });
  }

  function setupLightbox() {
    const box = $("#lightbox");
    const img = $("#lightbox-img");
    function open(src, alt) {
      img.src = src;
      img.alt = alt || "";
      box.hidden = false;
      box.classList.add("open");
    }
    function close() {
      box.classList.remove("open");
      box.hidden = true;
      img.src = "";
    }
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-gallery]");
      if (btn) {
        const g = GALLERY[Number(btn.dataset.gallery)];
        open(g.src, g.alt);
      }
    });
    $("#lightbox-close").addEventListener("click", close);
    box.addEventListener("click", (e) => { if (e.target === box) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  }

  function init() {
    if ($("#baguette-grid")) {
      renderCards(MENU.baguettes, $("#baguette-grid"));
      renderCards(MENU.sides, $("#sides-grid"));
      renderDrinks($("#drinks-list"));
      setupTabs();
    }
    if ($("#gallery-grid")) renderGallery();
    if ($("#pickup-form")) renderCart();
    if ($("#open-badge") || $("#closed-badge")) updateOpenBadge();
    if ($(".nav-toggle") && $("#site-nav")) setupNav();
    if ($("#lightbox")) setupLightbox();
    setupEventQuote();

    document.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) requestAdd(add.dataset.add);
      if (e.target.dataset.inc) changeQty(e.target.dataset.inc, 1);
      if (e.target.dataset.dec) changeQty(e.target.dataset.dec, -1);
    });

    if ($("#sheet-cancel")) {
      $("#sheet-cancel").addEventListener("click", closeSheet);
      $("#sheet-backdrop").addEventListener("click", closeSheet);
      $("#sheet-add").addEventListener("click", () => {
        if (!pendingItem) return;
        const veggies = $$("input[name='veg']:checked", sheet).map((el) => el.value);
        const sauces = $$("input[name='sauce']:checked", sheet).map((el) => el.value);
        const salads = ($("#sheet-salads")?.value || "").trim();
        addToCart({ id: pendingItem.id, qty: 1, veggies, sauces, salads });
        closeSheet();
        const pickup = document.getElementById("pickup");
        if (pickup) pickup.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && sheet.classList.contains("open")) closeSheet();
      });
    }

    function validatePickupForm(form) {
      const err = $("#pickup-error");
      const ok = $("#pickup-success");
      const payOk = $("#pickup-pay-success");
      if (err) err.classList.remove("show");
      if (ok) ok.classList.remove("show");
      if (payOk) payOk.classList.remove("show");
      if (!cart.length) return "בחרו לפחות פריט אחד מהתפריט.";
      if (!form.name.value.trim()) return "נא למלא שם.";
      if (!validPhone(form.phone.value)) return "נא למלא מספר טלפון תקין.";
      return validPickupSlot(form.time.value) || "";
    }

    const pickupForm = $("#pickup-form");
    if (pickupForm) {
      pickupForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const err = $("#pickup-error");
        const msg = validatePickupForm(form);
        if (msg) {
          err.textContent = msg;
          err.classList.add("show");
          return;
        }
        try {
          await apiPost("/api/v1/" + TENANT + "/orders", {
            channel: "whatsapp",
            fulfillment: "pickup",
            paymentStatus: "unpaid",
            customerName: form.name.value.trim(),
            customerPhone: form.phone.value.trim(),
            pickupAt: form.time.value,
            notes: form.notes.value.trim(),
            items: cartItems(),
            src: publicSrc()
          });
        } catch (ex) { /* WhatsApp still goes out if the board is unreachable */ }
        const url = waUrl(buildPickupMessage(form));
        $("#pickup-success").classList.add("show");
        window.open(url, "_blank", "noopener");
      });

      const payBtn = $("#pickup-pay");
      if (payBtn) {
        payBtn.addEventListener("click", async () => {
          const form = pickupForm;
          const err = $("#pickup-error");
          const msg = validatePickupForm(form);
          if (msg) {
            err.textContent = msg;
            err.classList.add("show");
            return;
          }
          payBtn.disabled = true;
          try {
            const data = await apiPost("/api/v1/" + TENANT + "/checkout", {
              customerName: form.name.value.trim(),
              customerPhone: form.phone.value.trim(),
              pickupAt: form.time.value,
              notes: form.notes.value.trim(),
              items: cartItems(),
              src: publicSrc()
            });
            const payOk = $("#pickup-pay-success");
            if (payOk) payOk.classList.add("show");
            location.href = data.checkoutUrl;
          } catch (ex) {
            err.textContent = ex.message || "לא ניתן לפתוח תשלום בדיקה כרגע.";
            err.classList.add("show");
            payBtn.disabled = false;
          }
        });
      }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
