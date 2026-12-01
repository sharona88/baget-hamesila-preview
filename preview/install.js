import { createStore } from "../server/store.js";
import { createHandler } from "../server/handler.js";
import { seedDemo } from "../server/seed.js";
import { DEMO_AUTH } from "./demo-auth.js";
import { TENANT_SLUG } from "../shared/catalog.js";

const STORAGE_KEY = "baget-hamesila-preview-v1";

export async function installPreviewBackend() {
  const store = createStore();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) store.fromJSON(JSON.parse(raw));
  } catch { /* empty */ }

  const tenant = await seedDemo(store, {
    email: DEMO_AUTH.email,
    pinSalt: DEMO_AUTH.pinSalt,
    pinHash: DEMO_AUTH.pinHash
  });

  // Preview-only open access. Server mode never uses this installer.
  if (window.BAGET?.AUTH_REQUIRED === false) {
    const owner = store.findOwner(tenant.id, DEMO_AUTH.email);
    if (owner) {
      const { token } = await store.createSession(tenant.id, owner.id);
      window.BAGET_PREVIEW_TOKEN = token;
    }
  }

  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store.toJSON())); } catch { /* quota */ }
  };
  persist();

  const publicBase = (function () {
    const p = location.pathname;
    if (p.includes("/admin/")) return location.origin + p.replace(/\/admin\/.*$/, "");
    if (p.includes("/pay/")) return location.origin + p.replace(/\/pay\/.*$/, "");
    const parts = p.split("/").filter(Boolean);
    if (parts.length && parts[parts.length - 1].includes(".")) parts.pop();
    return location.origin + (parts.length ? "/" + parts.join("/") : "");
  })();
  const env = {
    preview: true,
    paymentProvider: "mock",
    defaultTenant: TENANT_SLUG,
    publicBase: publicBase.replace(/\/$/, "") || location.origin,
    allowOrigins: ["*"],
    secrets: window.__BAGET_PREVIEW_SECRETS
  };
  if (!env.secrets?.paymentWebhookSecret) {
    const existing = sessionStorage.getItem("baget-preview-webhook-secret");
    const secret = existing || [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("baget-preview-webhook-secret", secret);
    env.secrets = {
      paymentWebhookSecret: secret,
      woltWebhookSecret: secret,
      growWebhookSecret: "",
      tranzilaResponseHashKey: "",
      cardcomApiKey: ""
    };
  }

  const handle = createHandler({ store, env, apiBasePath: "" });
  const orig = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url, location.href);
    if (url.pathname.includes("/api/")) {
      const sliced = url.pathname.replace(/^.*\/api\//, "/api/");
      const inner = new Request(`${url.origin}${sliced}${url.search}`, request);
      const res = await handle(inner);
      persist();
      return res;
    }
    return orig(request);
  };

  window.BAGET_PREVIEW_RESET = () => {
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  };
  window.BAGET_PREVIEW_READY = true;
}
