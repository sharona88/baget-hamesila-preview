const cfg = window.BAGET || {};
const params = new URLSearchParams(location.search);
const tenant = params.get("tenant") || cfg.tenant || "baget-hamesila";
const sessionToken = params.get("session") || "";
const app = document.getElementById("app");
const apiBase = cfg.apiBase || "";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function load() {
  if (!sessionToken) {
    app.innerHTML = `<h1>חסר מזהה תשלום</h1><p><a href="../index.html#pickup">חזרה להזמנה</a></p>`;
    return;
  }
  const res = await fetch(`${apiBase}/api/v1/${tenant}/pay/session/${encodeURIComponent(sessionToken)}`);
  const data = await res.json();
  if (!res.ok) {
    app.innerHTML = `<h1>לא ניתן להשלים את התשלום</h1><p class="lede">${esc(data.error === "session_expired" ? "פג תוקף הקישור. יש לחזור ולהזמין מחדש." : "ההזמנה לא נמצאה.")}</p><p><a href="../index.html#pickup">חזרה להזמנה</a></p>`;
    return;
  }
  if (data.status === "paid") return success(data);
  const o = data.order || {};
  const items = (o.items || []).map((i) => `<li>${esc(i.qty)} × ${esc(i.name)}</li>`).join("");
  app.innerHTML = `<div class="card">
    <h1>תשלום לאיסוף</h1>
    <p class="lede">זהו תשלום בדיקה. לא מוזנים פרטי כרטיס, לא יחויב כרטיס אמיתי, והכסף לא עובר לשרון ולא לחשבון אחר. כשהעסק יתחבר, הסליקה תעבור רק בחשבון של בעלת העסק.</p>
    <p><strong>${esc(data.business?.name || "באגט המסילה")}</strong><br>${esc(data.business?.address || "")}</p>
    <p>איסוף: ${esc((o.pickupAt || "").replace("T", " בשעה "))}<br>על שם ${esc(o.customerName)}</p>
    <ul class="item-list">${items}</ul>
    <p><strong>סה״כ לתשלום: ${esc(data.amountLabel)}</strong></p>
    <p class="error" id="pay-err" hidden></p>
    <div class="actions">
      <button class="btn gold" id="pay">אישור תשלום בדיקה</button>
      <button class="btn ghost" id="fail">ביטול</button>
    </div>
  </div>`;
  app.querySelector("#pay").onclick = () => confirm(false);
  app.querySelector("#fail").onclick = () => confirm(true);
}

async function confirm(fail) {
  const err = document.getElementById("pay-err");
  try {
    const res = await fetch(`${apiBase}/api/v1/${tenant}/pay/sandbox/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionToken, fail })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "התשלום נכשל");
    if (fail || data.failed) {
      app.innerHTML = `<div class="card"><h1>התשלום בוטל</h1><p class="lede">ההזמנה לא שולמה. אפשר לחזור ולבחור וואטסאפ או לנסות שוב במצב בדיקה.</p><p><a class="btn gold" href="../index.html#pickup">חזרה להזמנה</a></p></div>`;
      return;
    }
    const sess = await (await fetch(`${apiBase}/api/v1/${tenant}/pay/session/${encodeURIComponent(sessionToken)}`)).json();
    success(sess);
  } catch (x) {
    if (err) { err.hidden = false; err.textContent = x.message; }
  }
}

function success(data) {
  const o = data.order || {};
  app.innerHTML = `<div class="card">
    <h1>ההזמנה התקבלה</h1>
    <p class="lede">התשלום סומן כשולם במצב בדיקה בלבד. ההזמנה ממתינה להכנה. האיסוף מבית לחם 34, ירושלים${o.pickupAt ? ", ב־" + esc(String(o.pickupAt).replace("T", " בשעה ")) : ""}.</p>
    <p><strong>${esc(data.amountLabel)}</strong> · מספר הזמנה ${esc(o.id || "")}</p>
    <p><a class="btn gold" href="../index.html">חזרה לאתר</a></p>
  </div>`;
}

load();
