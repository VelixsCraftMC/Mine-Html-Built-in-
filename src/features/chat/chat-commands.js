import { runCommand } from "../../command/run-command.js";

// Kirim teks dari kolom chat: "/perintah" dijalankan lokal (daftar di src/command/), selain itu jadi pesan pemain.
// Mengembalikan false bila teks kosong (tidak ada yang dikirim).
export function submitChat(ctx, raw) {
  const chat = ctx.chat;
  const text = String(raw).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, Math.round(chat.opt.maxLength));
  if (!text) return false;
  if (text[0] === "/") runCommand(ctx, text);
  else chat.player(text);
  return true;
}
