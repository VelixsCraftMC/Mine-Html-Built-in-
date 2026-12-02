import { GameFS } from "../core/storage/game-fs.js";

const FILE = "mods/mods-state.json";   // di folder mods/ (bukan .cache/): membersihkan cache tidak menghapus status mod

// Status bersama sistem mod (satu objek, dibaca ModsScreen):
//   host     CargoHost (ada setelah loadMods)       restart  true bila ada perubahan yang baru berlaku setelah game dimulai ulang
//   disabled id mod yang dicopot (nonaktif)         seeded   nama berkas bawaan yang sudah pernah disalin ke folder mods/
export const ModManager = {
  host: null,
  restart: false,
  disabled: new Set(),
  seeded: new Set(),

  async loadState() {
    const s = await GameFS.readJson(FILE, {});
    this.disabled = new Set(Array.isArray(s.disabled) ? s.disabled.filter(x => typeof x === "string") : []);
    this.seeded = new Set(Array.isArray(s.seeded) ? s.seeded.filter(x => typeof x === "string") : []);
  },

  async saveState() {
    try { await GameFS.writeJson(FILE, { disabled: Array.from(this.disabled), seeded: Array.from(this.seeded) }); } catch (err) { console.warn("[Mods] status gagal disimpan:", err); }
  }
};
