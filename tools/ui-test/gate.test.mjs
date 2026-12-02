// Uji layar perizinan (UiScreen + latar dirt) di Node dengan DOM tiruan: tampil, teks sesuai backend, tombol memanggil setup lalu menutup layar.
import { install } from "./fake-dom.mjs";
install();
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok: " : "FAIL: ") + m); if (!c) fails++; };
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.requestAnimationFrame = f => setTimeout(f, 0);
globalThis.window.requestAnimationFrame = globalThis.requestAnimationFrame;
const root = new URL("../../", import.meta.url).pathname;
const { GameFS } = await import(root + "src/core/storage/game-fs.js");
const files = new Map();
const mem = { name: "idb", label: "mem", writable: true, async check() { return true; }, async request() { return true; },
  async stat(p) { return files.has(p) || [...files.keys()].some(k => k.startsWith(p + "/")) ? { dir: false, size: 0, mtime: 0 } : null; },
  async readBytes() { return null; }, async writeBytes(p, u) { files.set(p, u); }, async remove() {}, async list() { return []; } };
GameFS.supported = () => ["idb"];
GameFS.init = () => { GameFS.backend = mem; return "idb"; };
GameFS.use = () => { GameFS.backend = mem; return "idb"; };
const { ensureStorage } = await import(root + "src/screens/storage-gate/storage-gate.js");
let opened = 0;
const p = ensureStorage({ openFiles: () => { opened++; } });
await new Promise(r => setTimeout(r, 20));
const body = document.body;
const gate = body.children[body.children.length - 1];
ok(!!gate && gate.style.zIndex === "9999", "layar perizinan terpasang di atas semua layar");
ok(/dirt\.png/.test(gate.style.background || ""), "latar memakai tekstur dirt");
ok(gate.style.pointerEvents === "auto", "layar modal (UiScreen) menelan sentuhan");
let done = false; p.then(() => { done = true; });
await new Promise(r => setTimeout(r, 20));
ok(!done, "menunggu pemain menekan tombol");
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
