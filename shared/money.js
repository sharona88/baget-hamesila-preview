/** Amounts are stored in agorot (integer) to avoid float errors. */

export function shekel(agorot, { zeros = false } = {}) {
  const n = Number(agorot) || 0;
  const vis = n / 100;
  const formatted = new Intl.NumberFormat("he-IL", {
    minimumFractionDigits: zeros || n % 100 ? 2 : 0,
    maximumFractionDigits: 2
  }).format(vis);
  return `₪${formatted}`;
}

export function toAgorot(shekels) {
  return Math.round(Number(shekels) * 100);
}

export function jerusalemDateISO(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

export function jerusalemHour(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("hour")}:${get("minute")}`;
}
