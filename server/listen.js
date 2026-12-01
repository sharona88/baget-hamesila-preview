import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { createStore } from "./store.js";
import { createHandler } from "./handler.js";
import { seedDemo } from "./seed.js";

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dataDir = path.join(root, "data");
const dataFile = process.env.DATA_FILE || path.join(dataDir, "db.json");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    out[t.slice(0, i)] = t.slice(i + 1);
  }
  return out;
}

const fileEnv = {
  ...loadEnvFile(path.join(root, "secrets", "demo-owner-login.txt")),
  ...loadEnvFile(path.join(root, ".env"))
};
for (const [k, v] of Object.entries(fileEnv)) {
  if (process.env[k] == null) process.env[k] = v;
}

const store = createStore();
if (fs.existsSync(dataFile)) {
  try { store.fromJSON(JSON.parse(fs.readFileSync(dataFile, "utf8"))); } catch { /* start fresh */ }
}

function persist() {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const tmp = dataFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store.toJSON(), null, 2));
  fs.renameSync(tmp, dataFile);
}

const email = process.env.EMAIL || "owner@demo.baget-hamesila.local";
const pin = process.env.PIN;
if (!pin) {
  console.error("Missing PIN in secrets/demo-owner-login.txt or env");
  process.exit(1);
}

await seedDemo(store, { email, pin });
persist();

const publicBase = process.env.PUBLIC_BASE || `http://127.0.0.1:${process.env.PORT || 8765}`;
const env = {
  preview: process.env.PREVIEW !== "0",
  paymentProvider: process.env.PAYMENT_PROVIDER || "mock",
  defaultTenant: process.env.TENANT_SLUG || "baget-hamesila",
  publicBase,
  allowOrigins: (process.env.ALLOW_ORIGINS || "*").split(",").map((s) => s.trim()),
  secrets: {
    paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET,
    growWebhookSecret: process.env.GROW_WEBHOOK_SECRET || "",
    woltWebhookSecret: process.env.WOLT_WEBHOOK_SECRET,
    checkoutTokenSecret: process.env.CHECKOUT_TOKEN_SECRET,
    tranzilaResponseHashKey: process.env.TRANZILA_RESPONSE_HASH_KEY || "",
    cardcomApiKey: process.env.CARDCOM_API_KEY || ""
  }
};

const handle = createHandler({ store, env });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

function serverConfigJs() {
  return `window.BAGET = {
  tenant: ${JSON.stringify(env.defaultTenant)},
  preview: ${JSON.stringify(!!env.preview)},
  mode: "server",
  apiBase: "",
  publicBase: ${JSON.stringify(publicBase)},
  payments: { mode: ${JSON.stringify(env.paymentProvider)}, testMode: ${JSON.stringify(env.paymentProvider === "mock")} }
};\n`;
}

function safeFile(rel) {
  const clean = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = path.join(root, clean);
  if (!full.startsWith(root)) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, publicBase);
    if (u.pathname === "/config.js") {
      res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
      res.end(serverConfigJs());
      return;
    }
    if (u.pathname.startsWith("/api/")) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const request = new Request(u, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
      const response = await handle(request);
      persist();
      const rh = {};
      response.headers.forEach((v, k) => { rh[k] = v; });
      res.writeHead(response.status, rh);
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let rel = decodeURIComponent(u.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    if (rel === "/") rel = "/index.html";
    let file = safeFile(rel.slice(1));
    if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { "content-type": TYPES[ext] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
      return;
    }
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  } catch (err) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end("Server error");
  }
});

const port = Number(process.env.PORT || 8765);
server.listen(port, "0.0.0.0", () => {
  console.log(`Baget HaMesila listening on ${publicBase}`);
  console.log("Owner app: " + publicBase + "/admin/");
  console.log("Preview mode, mock payments, no live Wolt connection.");
});
