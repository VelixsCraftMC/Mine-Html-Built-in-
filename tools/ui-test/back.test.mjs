// Tes: tombol Esc/kembali terpusat (ScreenManager.back) tanpa layar ganda + screen yang memakai template UiScreen.
// Jalankan: node tools/ui-test/back.test.mjs
import { install } from "./fake-dom.mjs";
install();
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const stub = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : (k === "then" || typeof k === "symbol" ? undefined : () => 1)) });

await import(P + "screens/index.js");
const { ScreenRegistry } = await import(P + "core/screen/screen-registry.js");
const { ScreenManager } = await import(P + "core/screen/screen-manager.js");
const { Screen } = await import(P + "core/screen/screen.js");
const { UiScreen } = await import(P + "ui/ui-screen.js");

// Semua screen yang dulu berdiri sendiri kini turunan UiScreen
for (const id of ["options", "skin-options", "video", "debug-options", "confirm-link", "keybinds"]) {
  const reg = ScreenRegistry.get(id);
  if (reg.load) await reg.load();   // screen malas: modul dimuat dulu
  const profile = { parts: {}, mainHand: "right", setPart() {}, setMainHand() {} };
  const debug = { mode: () => "off", setMode() {}, profile: () => "default", applyProfile() {}, flush() {} };
  const ctx = stub({ options: { guiScale: 0, fov: 70, controls: {} }, screens: stub(), profile, debug, video: stub(), camera: stub(), stats: stub(), keybinds: stub() });
  try {
    const s = reg.create(ctx, { url: "https://example.com/a/very/long/link" });
    s.id = id; s.onResize(852, 393);
    ok(s instanceof UiScreen, id + ": memakai template UiScreen, tertata tanpa error");
    s.dispose();
  } catch (e) { fails++; console.log("FAIL", id, e.stack.split("\n").slice(0, 3).join(" | ")); }
}

// ScreenManager.back(): satu tingkat per Esc, tidak pernah menumpuk
const mk = defs => {
  const reg = { get: id => defs[id] };
  const m = new ScreenManager({}, reg);
  return m;
};
const def = (back, extra = {}) => Object.assign({ back, pausesGame: true, create: () => new Screen({}) }, extra);
const m = mk({ hud: { create: () => new Screen({}) }, pause: def("close"), options: def("pause"), video: def("options"), performance: def("video"), link: def("pause") });
m.open("hud");
ok(!m.back(), "HUD saja: back() = false (Esc membuka menu jeda)");
m.push("pause"); m.replace("options"); m.replace("video");
m.push("video");
ok(m.stack.length === 2 && m.top.id === "video", "push screen yang sudah terbuka tidak membuat layar ganda");
m.back(); ok(m.top.id === "options" && m.stack.length === 2, "Video -> Options (tidak ada Menu jeda menumpuk)");
m.replace("video"); m.replace("performance"); m.back(); ok(m.top.id === "video", "Performance -> Video");
m.back(); m.back(); ok(m.top.id === "pause" && m.stack.length === 2, "Options -> Pause");
m.back(); ok(m.top.id === "hud" && m.stack.length === 1, "Pause ditutup, kembali ke HUD");
m.push("link"); m.top.backId = "options"; m.back(); ok(m.top.id === "options", "screen.backId (konfirmasi tautan) menimpa tujuan bawaan");

// Esc di daftar nyata: setiap screen non-HUD punya tujuan kembali
for (const id of ["pause", "skin", "options", "controls", "controls-cinematic", "controls-freecam", "controls-zoom", "controls-screenshot", "keybinds", "confirm-link", "skin-options", "video", "performance", "inventory", "container", "mods", "mods-options", "ui-demo", "debug-options"]) {
  ok(!!ScreenRegistry.get(id).back, "registry: " + id + " punya back");
}
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
