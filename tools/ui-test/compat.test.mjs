import { install } from "./fake-dom.mjs";
install();
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
try {
  await import(P + "screens/index.js");
  const { ScreenRegistry } = await import(P + "core/screen/screen-registry.js");
  ok(ScreenRegistry.has("ui-demo") && ScreenRegistry.has("video") && ScreenRegistry.has("options"), "screens/index.js termuat; ui-demo, video, options terdaftar");
} catch (e) { fails++; console.log("FAIL impor screens/index.js:", e.message); }
try {
  await import(P + "command/index.js");
  const { CommandRegistry, findCommand } = await import(P + "command/command-registry.js");
  ok(!!findCommand("uidemo"), "command /uidemo terdaftar");
  const cmd = findCommand("uidemo"); const pushed = []; const msgs = [];
  cmd.run({ ctx: { screens: { push: (...a) => pushed.push(a) } }, chat: { system: (...a) => msgs.push(a) }, args: "top" });
  cmd.run({ ctx: { screens: { push: (...a) => pushed.push(a) } }, chat: { system: (...a) => msgs.push(a) }, args: "" });
  cmd.run({ ctx: { screens: { push: (...a) => pushed.push(a) } }, chat: { system: (...a) => msgs.push(a) }, args: "salah" });
  ok(JSON.stringify(pushed) === '[["ui-demo",{"footer":"top"}],["ui-demo",{"footer":"bottom"}]]' && msgs.length === 1, "/uidemo top|kosong membuka screen, argumen salah = pesan error");
  ok(JSON.stringify(cmd.suggest({ tokens: [] })) === '["bottom","top","none"]', "saran /uidemo");
} catch (e) { fails++; console.log("FAIL command:", e.message); }

// Video Settings (memakai ui-draw.js) + MenuChrome yang diubah
try {
  const { VideoScreen } = await import(P + "screens/video/video-screen.js");
  const stub = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : (k === "then" ? undefined : typeof k === "symbol" ? undefined : 1)) });
  const ctx = stub({ options: { guiScale: 0 }, screens: stub({ replace() {} }), video: stub() });
  const s = new VideoScreen(ctx); s.id = "video";
  s.onResize(852, 393);
  ok(s.body.items.length > 0 && s.search && s.chrome.sepBottom.style.display === "block" && s.chrome.sepTop.style.display === "block", "Video Settings (UiScreen + kolom cari): tertata, header + footer tampil");
  s.build("fps"); ok(s.body.items.length > 0 && s.body.items.length < 12, "Video Settings: pencarian 'fps' menyaring daftar");
  s.dispose();
} catch (e) { fails++; console.log("FAIL VideoScreen:", e.stack.split("\n").slice(0, 4).join(" | ")); }

// MenuChrome: tanpa footer / tanpa header
{
  const { MenuChrome } = await import(P + "screens/pause/menu-chrome.js");
  const st = document.createElement("div"), c = new MenuChrome(st);
  c.place({ W: 1000, H: 800, oy0: 0, k: 4 });
  ok(c.foot.style.display === "block" && c.head.style.display === "block", "chrome bawaan: header + footer tampil (33)");
  c.place({ W: 1000, H: 800, oy0: 1, k: 4, head: 99, foot: 0 });
  ok(c.foot.style.display === "none" && c.sepBottom.style.display === "none" && c.list.style.height === (800 - (1 + 99 * 4)) + "px", "chrome foot:0 -> footer & pemisahnya hilang, daftar sampai tepi bawah");
}
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
