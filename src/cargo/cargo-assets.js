import { GameFS } from "../core/storage/game-fs.js";
import { ModLinker } from "../core/mods/mod-linker.js";

// cargo.assets: baca berkas apa pun di dalam arsip .hm milik mod sendiri (src/, class/, library/, assets/, atau folder buatan mod).
// Mod bawaan game (bukan arsip) tidak punya berkas arsip: has() = false, pembacaan melempar error.
export function createAssets(pack, modId) {
  const missing = () => { throw new Error(`[${modId}] mod ini bukan arsip .hm`); };
  if (!pack) return { has: () => false, list: () => [], url: missing, urlSync: missing, bytes: missing, text: missing, json: missing };
  return {
    has: p => pack.has(p), list: prefix => pack.list(prefix), url: p => pack.url(p), urlSync: p => pack.urlSync(p),
    bytes: p => pack.bytes(p), text: p => pack.text(p), json: p => pack.json(p)
  };
}

// cargo.import("library/util.js"): impor modul milik mod sendiri secara malas (jalur di dalam arsip). Hasilnya modul ES biasa.
export async function importOwn(pack, modId, path) {
  if (!pack) throw new Error(`[${modId}] mod ini bukan arsip .hm`);
  return import(await ModLinker.link(modId, path));
}

// cargo.data: folder data milik mod di folder game: minecraft_html/data/<id>/ (dibuat saat pertama menulis). Untuk simpanan besar / berkas yang
// bisa dilihat pemain; simpanan kecil cukup pakai cargo.store / cargo.load.
export function createData(modId) {
  const at = p => `data/${modId}/${p}`;
  return {
    path: `data/${modId}/`,
    read: p => GameFS.readText(at(p)), readBytes: p => GameFS.readBytes(at(p)), readJson: (p, fb) => GameFS.readJson(at(p), fb),
    write: (p, t) => GameFS.writeText(at(p), t), writeBytes: (p, b) => GameFS.writeBytes(at(p), b), writeJson: (p, v) => GameFS.writeJson(at(p), v),
    exists: p => GameFS.exists(at(p)), remove: p => GameFS.remove(at(p)), list: (dir = "") => GameFS.list(at(dir).replace(/\/$/, ""))
  };
}
