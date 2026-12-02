import { parseHm, satisfies } from "../core/mods/hm-format.js";
import { ModRegistry } from "../core/mods/mod-registry.js";
import { MOD_POLICY } from "../core/mods/mod-policy.js";
import { AssetOverlay } from "../core/mods/asset-overlay.js";
import { ModLinker } from "../core/mods/mod-linker.js";
import { CargoHost, CARGO_VERSION } from "./cargo-api.js";
import { ModManager } from "./mod-state.js";
import { seedDefaults, scanMods } from "./mod-sources.js";

// Pemuat mod. Dua tahap supaya mod bisa membawa blok/tekstur/suara tanpa mengubah game:
//   prepareMods()  SEBELUM BlockTypes.load: pasang lapisan aset, salin mod bawaan, baca mods/*.hm, daftarkan ke ModRegistry,
//                  lalu aset (assets/) mod yang aktif dipasang ke jalur aset game.
//   loadMods(ctx)  SESUDAH dunia + screen siap: urut menurut depends, impor entry (modul ES dari arsip), panggil onLoad(cargo).
// Mod yang rusak (arsip salah, dependensi hilang, onLoad melempar error) ditandai state "error" dan dilewati; game dan mod lain tetap jalan.
// state: "pending" | "loaded" | "error" | "disabled" (dicopot pemain).
const textOf = async url => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); };

export const hasAssets = pack => !!pack && pack.list("assets/").length > 0;

function errorDef(file, msg) {
  const id = "broken-" + file.replace(/\.hm$/i, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+/, "x").slice(0, 40);
  return { id, name: file, version: "0", description: "", authors: [], license: "", icon: null, links: {}, depends: {}, library: false, environment: "client",
    entry: null, configScreen: null, order: 0, badges: [], parent: "", credits: {}, builtin: false, file, pack: null, state: "error", error: msg };
}

// Definisi + isian runtime untuk mod arsip dari folder game
export function archiveDef(item) {
  const m = item.pack.manifest;
  return Object.assign({}, m, { builtin: false, file: item.file, pack: item.pack, state: ModManager.disabled.has(m.id) ? "disabled" : "pending", error: "" });
}

// Urutkan agar dependensi dimuat lebih dulu (urutan semula dipertahankan selama tidak bertentangan). Siklus = dibiarkan berurutan.
function sortByDepends(mods) {
  const out = [], seen = new Set(), byId = new Map(mods.map(m => [m.id, m]));
  const visit = (m, path) => {
    if (seen.has(m.id) || path.has(m.id)) return;
    path.add(m.id);
    for (const dep of Object.keys(m.depends)) if (byId.has(dep)) visit(byId.get(dep), path);
    seen.add(m.id);
    out.push(m);
  };
  for (const m of mods) visit(m, new Set());
  return out;
}

function checkDepends(def) {
  for (const id of Object.keys(def.depends)) {
    const d = id === "cargo-api" && !ModRegistry.has(id) ? { version: CARGO_VERSION, state: "loaded" } : ModRegistry.get(id);
    if (!d) return `butuh mod "${id}" yang tidak ada`;
    if (d.state === "error") return `dependensi "${id}" gagal dimuat`;
    if (d.state === "disabled") return `dependensi "${id}" dicopot`;
    if (!satisfies(d.version, def.depends[id])) return `butuh "${id}" ${def.depends[id]} (terpasang ${d.version})`;
  }
  return null;
}

// Tahap 1. Aman dipanggil tanpa folder game (mod bawaan game tetap terdaftar).
export async function prepareMods() {
  AssetOverlay.install();
  ModLinker.setGameBase(new URL(".", document.baseURI).href);
  try { await ModManager.loadState(); await seedDefaults(); } catch (err) { console.warn("[Mods] persiapan folder mods gagal:", err); }
  let paths = [];
  try { paths = JSON.parse(await textOf(new URL(MOD_POLICY.index, document.baseURI).href)).mods || []; } catch (err) { console.warn("[Mods] index.json gagal dibaca:", err); }
  for (const path of paths) {
    const url = new URL(path, document.baseURI).href;
    try {
      const def = Object.assign(parseHm(await textOf(url)), { builtin: true, pack: null, state: "pending", error: "", url });
      if (ModRegistry.has(def.id)) throw new Error(`id "${def.id}" sudah dipakai`);
      ModRegistry.register(def);
    } catch (err) { console.warn(`[Mods] ${path} dilewati:`, err.message); }
  }
  for (const item of await scanMods()) {
    const def = item.pack ? archiveDef(item) : errorDef(item.file, item.error);
    if (ModRegistry.has(def.id)) { def.state = "error"; def.error = `id "${def.id}" sudah dipakai`; def.id = errorDef(item.file, "").id; def.pack = null; }
    ModRegistry.register(def);
    if (def.pack) {
      ModLinker.register(def.pack);
      if (def.state !== "disabled") await AssetOverlay.mount(def.pack).catch(err => { def.state = "error"; def.error = "aset gagal dipasang: " + err.message; });
    }
  }
}

// Tahap 2. Mengembalikan CargoHost (dipasang app di ctx.cargo).
export async function loadMods(ctx) {
  const host = ModManager.host = new CargoHost(ctx);
  for (const def of sortByDepends(ModRegistry.list().filter(m => m.state === "pending"))) await loadOne(host, def);
  host.events.emit("mods:ready", ModRegistry.list());
  return host;
}

export async function loadOne(host, def) {
  const fail = msg => { def.state = "error"; def.error = msg; console.warn(`[Mods] "${def.id}" gagal: ${msg}`); };
  const bad = checkDepends(def);
  if (bad) return fail(bad);
  if (!def.entry) { def.state = "loaded"; return; }   // mod deklaratif
  try {
    let mod;
    if (def.pack) mod = (await import(await ModLinker.link(def.id, def.entry))).default;
    else {
      const entry = new URL(def.entry, def.url);
      if (entry.origin !== new URL(def.url).origin) throw new Error("entry harus satu asal dengan berkas .hm");
      mod = (await import(entry.href)).default;
    }
    if (!mod || typeof mod.onLoad !== "function") throw new Error("entry wajib export default { onLoad(cargo) }");
    const cargo = host.api(def);
    if (typeof mod.onUnload === "function") cargo.undo.push(() => mod.onUnload());
    await mod.onLoad(cargo);
    def.state = "loaded";
  } catch (err) {
    host.unload(def.id);   // batalkan yang sempat didaftarkan sebelum gagal
    fail(err && err.message ? err.message : String(err));
  }
}
