import { GameFS } from "../core/storage/game-fs.js";
import { openHm } from "../core/mods/hm-archive.js";
import { ModRegistry } from "../core/mods/mod-registry.js";
import { MOD_POLICY } from "../core/mods/mod-policy.js";
import { AssetOverlay } from "../core/mods/asset-overlay.js";
import { ModLinker } from "../core/mods/mod-linker.js";
import { ModManager } from "./mod-state.js";
import { MODS_DIR, isHmName } from "./mod-sources.js";
import { archiveDef, hasAssets, loadOne } from "./mod-loader.js";

// Kelola mod saat game berjalan: pasang (import), copot/pasang kembali (nonaktif/aktif), hapus. Aturan umum:
//   mod tanpa berkas di assets/ = langsung berlaku (kode dimuat/dilepas lewat CargoApi, pendaftarannya dibatalkan otomatis);
//   mod berisi aset (blok, tekstur, suara, model, ...) = tersimpan dulu, baru berlaku setelah game dimulai ulang (isi dunia sudah terbentuk).
// Mod bawaan game (builtin) tidak bisa dicopot atau dihapus.
const fail = reason => ({ ok: false, reason });
const dependents = id => ModRegistry.list().filter(m => m.state === "loaded" && m.depends && id in m.depends);

const WHERE = { native: "Device storage", fsa: "Chosen folder", idb: "Browser storage" };

// Lokasi folder mods/ untuk ditampilkan: { dir: "minecraft_html/mods/", where: "Device storage", path: jalur lengkap }
export function modsFolderInfo() {
  const b = GameFS.backend;
  return { dir: `minecraft_html/${MODS_DIR}/`, where: (b && WHERE[b.name]) || "", path: GameFS.label };
}

export function restartNeeded() { return ModManager.restart; }
export function markRestart() { ModManager.restart = true; }   // folder mods/ diubah dari luar (File Manager)
function needRestart() { ModManager.restart = true; return true; }

function safeName(name, id) {
  const base = String(name || "").replace(/\.[^.]*$/, "").replace(/[^\w.\- ]+/g, "_").trim().slice(0, 60);
  return (base || id) + ".hm";
}

function drop(def) {
  if (ModManager.host) ModManager.host.unload(def.id);
  AssetOverlay.unmount(def.id);
}

// Pasang berkas .hm yang dipilih/dijatuhkan pemain. Mengembalikan { ok, reason?, restart?, id?, replaced? }.
export async function installMod(file) {
  if (!MOD_POLICY.upload) return fail(MOD_POLICY.reason);
  if (!file) return fail("No file");
  let pack;
  try { pack = await openHm(new Uint8Array(await file.arrayBuffer()), file.name); } catch (err) { return fail(err.message); }
  const id = pack.manifest.id, old = ModRegistry.get(id);
  if (old && old.builtin) { pack.dispose(); return fail(`"${id}" is a built-in mod`); }
  const name = old && old.file ? old.file : safeName(file.name, id);
  if (!isHmName(name)) { pack.dispose(); return fail("File must end with .hm"); }
  try { await GameFS.writeBytes(`${MODS_DIR}/${name}`, new Uint8Array(await file.arrayBuffer())); } catch (err) { pack.dispose(); return fail("Could not write to the mods folder"); }
  ModManager.disabled.delete(id);
  await ModManager.saveState();
  if (old) { pack.dispose(); needRestart(); return { ok: true, id, replaced: true, restart: true }; }   // pembaruan: berlaku setelah mulai ulang
  const def = archiveDef({ file: name, pack });
  ModRegistry.register(def);
  ModLinker.register(pack);
  if (hasAssets(pack)) return { ok: true, id, restart: needRestart() };
  if (ModManager.host) await loadOne(ModManager.host, def);
  return { ok: true, id, restart: false };
}

// Copot (enabled=false) atau pasang kembali (enabled=true). Dicatat di .cache/mods-state.json.
export async function setModEnabled(id, enabled) {
  const def = ModRegistry.get(id);
  if (!def) return fail("Unknown mod");
  if (def.builtin) return fail("Built-in mods can't be disabled");
  const heavy = hasAssets(def.pack) || dependents(id).length > 0;
  if (enabled) ModManager.disabled.delete(id); else ModManager.disabled.add(id);
  await ModManager.saveState();
  if (!enabled) {
    drop(def);
    def.state = "disabled";
    return { ok: true, restart: heavy ? needRestart() : false };
  }
  def.state = "pending";
  if (heavy) return { ok: true, restart: needRestart() };
  if (ModManager.host) await loadOne(ModManager.host, def);
  return { ok: true, restart: false };
}

// Hapus mod: berkasnya dihapus dari folder mods/
export async function removeMod(id) {
  const def = ModRegistry.get(id);
  if (!def) return fail("Unknown mod");
  if (def.builtin) return fail("Built-in mods can't be removed");
  const heavy = def.state === "loaded" && (hasAssets(def.pack) || dependents(id).length > 0);
  drop(def);
  try { if (def.file) await GameFS.remove(`${MODS_DIR}/${def.file}`); } catch (err) { return fail("Could not delete the file"); }
  ModManager.disabled.delete(id);
  await ModManager.saveState();
  ModRegistry.unregister(id);
  ModLinker.release(id);
  if (def.pack) def.pack.dispose();
  return { ok: true, restart: heavy ? needRestart() : false };
}
