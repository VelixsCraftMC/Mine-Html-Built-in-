// Uji sistem mod .hm di Node: arsip, penaut modul, lapisan aset, pemuat (prepareMods), kelola (pasang/copot/hapus), GameFS.
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
const fx = fs.mkdtempSync(path.join(os.tmpdir(), "hmfx-"));
execFileSync("python3", [new URL("./fixtures/make_fixtures.py", import.meta.url).pathname, fx]);
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok: " : "FAIL: ") + m); if (!c) fails++; };

// --- lingkungan peramban tiruan
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
globalThis.window = globalThis;
globalThis.document = { baseURI: "https://game.test/", createElement: () => ({ style: {}, getContext: () => null }), addEventListener() {}, body: { appendChild() {} } };
class FakeImg { get src() { return this._s; } set src(v) { this._s = v; } }
globalThis.HTMLImageElement = FakeImg; globalThis.HTMLMediaElement = class { get src() { return this._s; } set src(v) { this._s = v; } };
const root = new URL("../../", import.meta.url).pathname;
const real = async url => {
  const rel = String(url).replace("https://game.test/", "");
  if (rel === "mods/index.json") return new Response(JSON.stringify({ seed: ["demo.hm"] }), { status: 200 });
  if (rel === "mods/demo.hm") return new Response(fs.readFileSync(fx + "/demo.hm"), { status: 200 });
  const p = root + rel;
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return new Response("nope", { status: 404 });
  return new Response(fs.readFileSync(p), { status: 200 });
};
globalThis.fetch = real;

// --- GameFS dengan backend memori
const files = new Map();
const mem = {
  name: "idb", label: "mem", async check() { return true; }, async request() { return true; },
  async stat(p) { if (files.has(p)) return { dir: false }; return [...files.keys()].some(k => k.startsWith(p + "/")) ? { dir: true } : null; },
  async readBytes(p) { return files.has(p) ? files.get(p) : null; },
  async writeBytes(p, u8) { files.set(p, new Uint8Array(u8)); },
  async remove(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + "/")) files.delete(k); },
  async list(d) { const pre = d ? d + "/" : "", m = new Map(); for (const k of files.keys()) if (k.startsWith(pre)) { const r = k.slice(pre.length), i = r.indexOf("/"); m.set(i < 0 ? r : r.slice(0, i), i >= 0); } return [...m].map(([name, dir]) => ({ name, dir })); }
};
const { GameFS } = await import(root + "src/core/storage/game-fs.js");
GameFS.backend = mem;
await GameFS.mkdir("mods");
ok(files.has("mods/.keep"), "GameFS.mkdir membuat folder");
ok((await GameFS.list("mods")).length === 0, "GameFS.list menyembunyikan .keep");
await GameFS.writeJson("x/y.json", { a: 1 });
ok((await GameFS.readJson("x/y.json")).a === 1, "GameFS json bolak-balik");
let threw = false; try { await GameFS.readText("../etc/passwd"); } catch (e) { threw = true; }
ok(threw, "GameFS menolak jalur ..");

// --- prepareMods
const { prepareMods, installMod, removeMod, setModEnabled, restartNeeded } = await import(root + "src/cargo/index.js");
const { ModRegistry } = await import(root + "src/core/mods/mod-registry.js");
const { AssetOverlay } = await import(root + "src/core/mods/asset-overlay.js");
const { ModManager } = await import(root + "src/cargo/mod-state.js");
AssetOverlay.configure({ fetch: real, base: "https://game.test/" });
await prepareMods();
ok(files.has("mods/demo.hm"), "mod bawaan demo.hm disalin ke folder mods/");
ok(ModManager.seeded.has("demo.hm"), "salinan awal dicatat (mods/mods-state.json)");
const rg = ModRegistry.get("demo_mod");
ok(rg && rg.state === "pending" && !rg.builtin && rg.pack, "demo.hm terdaftar sebagai mod arsip (pending)");
ok(rg.icon && rg.icon.startsWith("blob:"), "ikon dari icon.png di dalam arsip");
ok(ModRegistry.has("cargo-api") && ModRegistry.get("cargo-api").builtin, "mod bawaan game tetap terdaftar");
ok(AssetOverlay.ids().includes("demo_mod"), "aset mod terpasang di lapisan aset");
ok(AssetOverlay.rewrite("assets/textures/entity/demo/demo.png").startsWith("blob:"), "tekstur mod dipetakan ke blob");
ok(AssetOverlay.rewrite("assets/textures/block/dirt.png") === "assets/textures/block/dirt.png", "aset bawaan tidak diubah");
const idx = await (await fetch("assets/blockstate/index.json")).json();
ok(idx.blocks.includes("demo_block") && idx.blocks.includes("dirt"), "index blockstate digabung (bawaan + mod)");
const im = new FakeImg(); im.src = "assets/textures/entity/demo/demo.png";
ok(im.src.startsWith("blob:"), "Image.src dibelokkan ke aset mod");

// --- seed tidak disalin ulang setelah dihapus pemain
files.delete("mods/demo.hm");
await prepareMods().catch(() => {});
ok(!files.has("mods/demo.hm"), "mod bawaan yang dihapus pemain tidak muncul lagi");

// --- kelola: nonaktif / aktif / hapus (railgun punya aset => butuh restart)
files.set("mods/demo.hm", fs.readFileSync(fx + "/demo.hm"));
let r = await setModEnabled("demo_mod", false);
ok(r.ok && r.restart && rg.state === "disabled" && ModManager.disabled.has("demo_mod"), "copot mod beraset: nonaktif + butuh restart");
ok(!AssetOverlay.ids().includes("demo_mod"), "aset mod dilepas dari lapisan aset");
ok((await GameFS.readJson("mods/mods-state.json")).disabled.includes("demo_mod"), "status nonaktif tersimpan");
r = await setModEnabled("demo_mod", true);
ok(r.ok && rg.state === "pending" && restartNeeded(), "pasang kembali: pending + restart");
r = await setModEnabled("cargo-api", false);
ok(!r.ok, "mod bawaan tidak bisa dicopot");

// --- import
const file = n => ({ name: n, arrayBuffer: async () => { const b = fs.readFileSync(fx + "/" + n); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
r = await installMod(file("lite.hm"));
ok(r.ok && !r.restart && r.id === "litemod" && files.has("mods/lite.hm"), "import mod tanpa aset: langsung terdaftar, tanpa restart");
ok(ModRegistry.get("litemod").state === "pending", "mod baru siap dimuat");
for (const [n, frag] of [["nomf.hm", "mf.json"], ["nosrc.hm", "src/"], ["evil.hm", "berbahaya"]]) {
  r = await installMod(file(n));
  ok(!r.ok && r.reason.includes(frag), `import ${n} ditolak: ${r.reason}`);
}
r = await installMod({ name: "junk.hm", arrayBuffer: async () => new Uint8Array(50).buffer });
ok(!r.ok && /ZIP/.test(r.reason), "berkas bukan ZIP ditolak");
r = await installMod(file("lite.hm"));
ok(r.ok && r.replaced && r.restart, "import ulang id sama = pembaruan (butuh restart)");

// --- hapus
r = await removeMod("litemod");
ok(r.ok && !files.has("mods/lite.hm") && !ModRegistry.has("litemod"), "hapus mod: berkas dan pendaftaran hilang");
r = await removeMod("minecraft");
ok(!r.ok, "mod bawaan tidak bisa dihapus");

console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
