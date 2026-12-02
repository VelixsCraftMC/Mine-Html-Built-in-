import { Registry } from "../core/registry/registry.js";

// Definisi layer dunia: { id, create(ctx) -> layer, pass?: "background" | "scene", order?: number }
//   pass "background": digambar dulu tanpa depth test (langit, matahari, awan)
//   pass "scene" (default): digambar setelah depth dibersihkan, dengan depth test (pemain, blok, entitas)
//   order: urutan dalam pass-nya (kecil = lebih dulu)
// Layer = objek bebas dengan hook opsional: update(dtMs, ctx), render(camera), dispose().
const PASSES = ["background", "scene"];

export const LayerRegistry = new Registry("World", def => {
  if (typeof def.create !== "function") return "create(ctx) wajib berupa fungsi";
  if (def.pass !== undefined && !PASSES.includes(def.pass)) return `pass tidak dikenal: ${def.pass}`;
  return null;
});
