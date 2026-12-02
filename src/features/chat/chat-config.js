// Konstanta chat ala Minecraft Java. Satuan "px GUI" = piksel Minecraft sebelum diperbesar oleh skala GUI.
export const FONT_PX = 10;        // Mojangles: 1000 unit/em = 10 px GUI, jadi 10 px menghasilkan lebar huruf asli Minecraft
export const LINE_H = 9;          // tinggi satu baris chat (px GUI)
export const MAX_MESSAGES = 100;  // riwayat tersimpan (Java menyimpan 100)
export const MAX_INPUT = 256;     // panjang pesan maksimum (Java: 256)
export const COMPACT_LOOKBACK = 30; // pesan kembar dicari di sejumlah pesan terakhir (mode Compact Chat)

// 16 warna chat Minecraft
export const CHAT_COLORS = Object.freeze({
  black: "#000000", dark_blue: "#0000aa", dark_green: "#00aa00", dark_aqua: "#00aaaa",
  dark_red: "#aa0000", dark_purple: "#aa00aa", gold: "#ffaa00", gray: "#aaaaaa",
  dark_gray: "#555555", blue: "#5555ff", green: "#55ff55", aqua: "#55ffff",
  red: "#ff5555", light_purple: "#ff55ff", yellow: "#ffff55", white: "#ffffff"
});

// Nama warna atau "#rrggbb" -> "#rrggbb" (tidak dikenal = putih)
export function colorOf(name) {
  if (CHAT_COLORS[name]) return CHAT_COLORS[name];
  return typeof name === "string" && /^#[0-9a-f]{6}$/i.test(name) ? name.toLowerCase() : CHAT_COLORS.white;
}

// Bayangan teks Minecraft = warna dibagi 4 per kanal (putih -> #3f3f3f)
export function shadowOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return "#" + ((n & 0xfcfcfc) >> 2).toString(16).padStart(6, "0");
}

// Skala GUI otomatis ala Minecraft: bilangan bulat terbesar yang masih memuat 320 x 240 px GUI (mouse) atau
// 320 x 190 (layar sentuh, sama dengan hotbar: layar ponsel pendek, bilah browser memotong tinggi), dikali opsi pemain.
// Hasil = piksel PERANGKAT per px GUI (bulat, jadi huruf pixel-art tetap tajam).
const FIT_H_TOUCH = 190;
const FIT_H_MOUSE = 240;
function coarse() {
  try { return !window.matchMedia || window.matchMedia("(pointer: coarse)").matches; } catch (err) { return true; }
}

// setting = options.guiScale (satu skala GUI untuk semua screen): > 0 = skala tetap itu (x opsi pemain), 0 = Auto.
export function guiScale(cssW, cssH, dpr, userScale = 1, setting = 0) {
  if (Math.round(setting) >= 1) return Math.max(1, Math.round(Math.round(setting) * userScale));
  const fitH = coarse() ? FIT_H_TOUCH : FIT_H_MOUSE;
  const auto = Math.max(1, Math.min(Math.floor(cssW * dpr / 320), Math.floor(cssH * dpr / fitH)));
  return Math.max(1, Math.round(auto * userScale));
}

// Transparansi baris saat chat tertutup: tampil penuh, lalu memudar di 10% terakhir umurnya (rumus Minecraft)
export function fadeAlpha(ageMs, visibleMs) {
  const d = Math.min(1, Math.max(0, 1 - ageMs / visibleMs)) * 10;
  return Math.min(1, d) ** 2;
}

// Kotak saran command (ala Minecraft Java)
export const SUGGEST_ROWS = 7;            // saran tampil sekaligus; sisanya digulir (titik-titik di tepi = masih ada)
export const SUGGEST_ROW_H = 12;          // tinggi satu baris saran (px GUI)
export const SUGGEST_BG = "rgba(0,0,0,0.82)";
export const SUGGEST_Z = 10002;
export const GHOST_COLOR = "#808080";     // teks sisa saran di kolom input
