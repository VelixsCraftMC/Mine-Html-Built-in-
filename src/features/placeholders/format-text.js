import { Placeholders } from "./placeholder-registry.js";
import { parseTags, stripTags } from "./text-tags.js";

// Pintu tunggal pemformat teks: placeholder dulu, lalu tag warna. Dipakai ModsScreen, /papi, dan mod lain.
//   formatText(text, ctx)  -> segmen [{ text, color }] siap untuk chat.add / drawSegs
//   formatPlain(text, ctx) -> string tanpa tag (untuk pencarian dan log)
export function formatText(text, ctx) {
  return parseTags(Placeholders.resolve(text, ctx));
}

export function formatPlain(text, ctx) {
  return stripTags(Placeholders.resolve(text, ctx));
}
