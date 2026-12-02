import { Registry } from "../core/registry/registry.js";

// Definisi command: { id, description, usage?, aliases?: [], run({ ctx, chat, args, name }) | syntax: [node...] }
//   syntax    pohon sintaks ala Brigadier (lihat syntax.js): error berposisi, warna argumen, tooltip, saran otomatis.
//             Command dengan syntax tidak perlu run; tiap node punya exec sendiri. Tanpa syntax = cara lama (run + suggest).
//   id        nama tanpa "/" (huruf kecil)       usage  mis. "/time set <nilai>" (untuk /help)
//   suggest   opsional: ({ ctx, tokens, current }) -> string[] saran argumen (tokens = argumen sebelum yang sedang diketik)
//   category  diisi otomatis dari folder (chat, word, ...) bila kosong; hanya untuk pengelompokan /help
// Menambah command = satu file di folder kategorinya + satu baris di command/index.js.
export const CommandRegistry = new Registry("Command", def => {
  if (typeof def.run !== "function" && !Array.isArray(def.syntax)) return "run({ ctx, chat, args }) atau syntax: [node] wajib ada";
  if (def.id !== def.id.toLowerCase() || /\s/.test(def.id)) return "id harus huruf kecil tanpa spasi";
  return null;
});

// Cari command lewat id atau alias; null bila tidak ada
export function findCommand(name) {
  const list = CommandRegistry.list();
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.id === name || (c.aliases && c.aliases.includes(name))) return c;
  }
  return null;
}
