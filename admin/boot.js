import { installPreviewBackend } from "../preview/install.js";

const cfg = window.BAGET || {};
if (cfg.mode !== "server") {
  await installPreviewBackend();
}
await import("./admin.js");
