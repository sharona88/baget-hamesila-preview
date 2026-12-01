const enc = new TextEncoder();

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const clean = String(hex || "").trim().toLowerCase();
  if (clean.length % 2) throw new Error("bad hex");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function safeEq(a, b) {
  const x = enc.encode(String(a ?? ""));
  const y = enc.encode(String(b ?? ""));
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export async function sha256Hex(data) {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return toHex(digest);
}

export async function hmacSha256Hex(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  const sig = await crypto.subtle.sign("HMAC", key, bytes);
  return toHex(sig);
}

export function parseSignatureHeader(header) {
  const raw = String(header || "").trim();
  if (!raw) return "";
  const m = raw.match(/^(?:sha256|v1)=([0-9a-f]+)$/i);
  return m ? m[1].toLowerCase() : raw.toLowerCase();
}

export async function verifyHmacSignature(secret, rawBody, header) {
  if (!secret) return false;
  const expected = await hmacSha256Hex(secret, rawBody);
  return safeEq(expected, parseSignatureHeader(header));
}

export function randomToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export async function hashToken(token) {
  return sha256Hex(String(token));
}

export async function hashPin(pin, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 },
    key,
    256
  );
  return { salt: toHex(salt), hash: toHex(bits) };
}

export async function verifyPin(pin, saltHex, hashHex) {
  if (!pin || !saltHex || !hashHex) return false;
  const got = await hashPin(pin, saltHex);
  return safeEq(got.hash, hashHex);
}

export { toHex, fromHex };
