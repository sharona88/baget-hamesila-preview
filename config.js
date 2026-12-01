window.BAGET = window.BAGET || {
  tenant: "baget-hamesila",
  preview: true,
  mode: "browser",
  apiBase: "",
  publicBase: "",
  payments: { mode: "mock", testMode: true },
  // Static preview only. Set true to bring the admin login screen back.
  // Server mode keeps auth regardless of this flag.
  AUTH_REQUIRED: false
};
