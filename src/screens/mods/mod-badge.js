import { textWidth } from "../../features/chat/pixel-text.js";
import { put } from "./mod-text.js";

// Warna lencana diukur dari Mod Menu: outline lebih terang, isi lebih gelap.
export const BADGES = Object.freeze({
  library: { label: "Library", outline: "#107454", fill: "#093929" },
  client: { label: "Client", outline: "#2b4b7c", fill: "#0e2a55" },
  deprecated: { label: "Deprecated", outline: "#841426", fill: "#530c17" },
  modpack: { label: "Modpack", outline: "#7a2b7c", fill: "#510d54" },
  minecraft: { label: "Minecraft", outline: "#6f6c6a", fill: "#31302f" }
});
export const BADGE_H = 11;
const TEXT = "#c8c8c8";

export const badgeWidth = label => textWidth(label) + 6;

// Lencana (outline 1 px tanpa piksel sudut, isi, teks) dengan pojok kiri-atas di (x, y)
export function drawBadge(g, x, y, b) {
  const w = badgeWidth(b.label), h = BADGE_H;
  g.fillStyle = b.fill; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = b.outline;
  g.fillRect(x + 1, y, w - 2, 1); g.fillRect(x + 1, y + h - 1, w - 2, 1);
  g.fillRect(x, y + 1, 1, h - 2); g.fillRect(x + w - 1, y + 1, 1, h - 2);
  put(g, b.label, TEXT, x + 3, y + 1);
  return w;
}

// Lencana angka anak di pojok kanan-bawah ikon (warna sama dengan Library), 9 px tinggi
export function drawCount(g, right, bottom, n) {
  const t = String(n), w = textWidth(t) + 3, x = right - w, y = bottom - 9, b = BADGES.library;
  g.fillStyle = b.fill; g.fillRect(x + 1, y + 1, w - 2, 7);
  g.fillStyle = b.outline;
  g.fillRect(x + 1, y, w - 2, 1); g.fillRect(x + 1, y + 8, w - 2, 1); g.fillRect(x, y + 1, 1, 7); g.fillRect(x + w - 1, y + 1, 1, 7);
  put(g, t, TEXT, x + 2, y);
}

// Daftar lencana yang tampil untuk satu mod, urut seperti Mod Menu
export function badgesOf(def) {
  const out = [];
  for (const id of ["library", "client", "deprecated", "modpack", "minecraft"]) if (def.badges.includes(id)) out.push(BADGES[id]);
  return out;
}
