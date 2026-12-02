import { GameFS } from "../core/storage/game-fs.js";
import { openHm } from "../core/mods/hm-archive.js";
import { ModManager } from "./mod-state.js";

export const MODS_DIR = "mods";
export const isHmName = n => /\.hm$/i.test(n);

// Salin mod bawaan (daftar "seed" di mods/index.json di samping index.html) ke folder game mods/ sekali saja per berkas, agar pemain
// bisa menghapusnya. Berkas yang pernah disalin dicatat (.cache/mods-state.json): dihapus pemain = tidak muncul lagi.
export async function seedDefaults() {
  let names = [];
  try {
    const res = await fetch("mods/index.json", { cache: "no-cache" });
    if (res.ok) names = ((await res.json()).seed || []).filter(n => typeof n === "string" && isHmName(n) && !n.includes("/"));
  } catch (err) { return; }
  let changed = false;
  for (const name of names) {
    if (ModManager.seeded.has(name)) continue;
    try {
      if (!(await GameFS.exists(`${MODS_DIR}/${name}`))) {
        const res = await fetch(`mods/${name}`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        await GameFS.writeBytes(`${MODS_DIR}/${name}`, new Uint8Array(await res.arrayBuffer()));
      }
      ModManager.seeded.add(name);
      changed = true;
    } catch (err) { console.warn(`[Mods] mod bawaan ${name} gagal disalin:`, err); }
  }
  if (changed) await ModManager.saveState();
}

// Baca semua *.hm di folder game mods/. Mengembalikan [{ file, pack | null, error }]; berkas rusak tidak menghentikan yang lain.
export async function scanMods() {
  const out = [];
  let entries = [];
  try { entries = (await GameFS.list(MODS_DIR)).filter(e => !e.dir && isHmName(e.name)); } catch (err) { console.warn("[Mods] folder mods/ tidak terbaca:", err); }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    try {
      const bytes = await GameFS.readBytes(`${MODS_DIR}/${e.name}`);
      out.push({ file: e.name, pack: await openHm(bytes, e.name), error: "" });
    } catch (err) { out.push({ file: e.name, pack: null, error: err && err.message ? err.message : String(err) }); }
  }
  return out;
}
