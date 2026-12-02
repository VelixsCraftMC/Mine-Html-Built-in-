import { parseLine, CommandError } from "./syntax.js";

// Menjalankan satu baris command DENGAN "/" di depan (posisi error dihitung dari awal teks, seperti Minecraft).
// Error sintaks tampil merah dua baris: pesan, lalu konteks dengan penanda "<--[HERE]". Error di dalam command ditangkap, game tetap jalan.
export function runCommand(ctx, text) {
  const chat = ctx.chat, res = parseLine(text);
  try {
    if (res.error) throw res.error;
    const def = res.def, name = text.slice(1).split(/\s/)[0];
    if (res.legacy) return def.run({ ctx, chat, args: text.slice(1 + name.length).trim(), name });
    const exec = res.exec || def.run;
    exec({ ctx, chat, values: res.values, name, def });
  } catch (err) {
    if (err instanceof CommandError) {
      chat.system(err.raw, "red");
      const parts = err.contextParts();
      if (parts) chat.add(parts, undefined, text); // [HERE] bisa diklik: isi kolom chat dengan command yang salah untuk diperbaiki
      return;
    }
    console.error(`[Command] ${text} gagal:`, err);
    chat.system("Unexpected error occurred while trying to execute that command", "red");
  }
}
