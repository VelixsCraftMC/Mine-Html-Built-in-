import { Registry } from "../../core/registry/registry.js";

// Jenis mob: { id, name, width, height, eye, speed, ... } (lihat chicken/chicken-type.js untuk semua kolom).
// Jenis baru = register definisi + model; MobStore, AI, fisika, dan renderer tidak perlu diubah.
export const MobTypes = new Registry("Mob", def => {
  if (!(def.width > 0) || !(def.height > 0)) return "width dan height wajib > 0";
  if (typeof def.pose !== "function") return "pose(mob, partial) wajib berupa fungsi";
  if (!def.model || !def.model.geo || !def.model.texture) return "model.geo dan model.texture wajib ada";
  return null;
});
