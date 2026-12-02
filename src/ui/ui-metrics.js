import { guiScale } from "../core/platform/gui-scale.js";
import { textWidth } from "../features/chat/pixel-text.js";

// Ukuran dasar template UI (px GUI). Semua screen dan elemen di folder ini memakai angka dari sini,
// jadi mengubah satu nilai di sini mengubah semua layar sekaligus.
export const BTN_H = 20;             // tinggi tombol / slider
export const LINE_H = 10;            // tinggi satu baris teks
export const COL_W = 150;            // satu kolom tombol (dua kolom + COL_GAP = BLOCK_W)
export const COL_GAP = 10;
export const BLOCK_W = COL_W * 2 + COL_GAP;   // lebar kolom isi bawaan (310)
export const ROW_GAP = 5;            // jarak vertikal antar elemen di daftar
export const BTN_GAP = 4;            // jarak antar tombol dalam satu baris
export const HEAD_H = 33;            // tinggi header (judul), sama dengan Minecraft Java
export const FOOT_H = 33;            // tinggi footer
export const LIST_PAD = 8;           // ruang di atas elemen pertama dan di bawah elemen terakhir daftar
export const BAR_W = 6;              // lebar bilah gulir
export const BAR_GAP = 8;            // jarak bilah gulir dari tepi kanan kolom
export const TIP_W = 190;            // lebar maksimum teks tooltip
export const FOOTER_W = { 1: 200, 2: 204 };   // lebar baris footer menurut jumlah tombol (selain itu: selebar kolom)

// Letak footer. "bottom" = di bawah layar, "top" = strip di bawah judul (di atas isi), "none" = tanpa footer.
export const FOOTERS = Object.freeze(["bottom", "top", "none"]);

// Membagi tinggi layar jadi tiga zona: judul (head), footer (foot), isi (body). Fungsi murni: tidak menyentuh DOM.
// Mengembalikan y awal + tinggi tiap zona dalam px GUI. Zona yang tidak ada = tinggi 0.
export function zones(footer, gh, headH = HEAD_H, footH = FOOT_H) {
  const f = footer === "top" || footer === "none" ? footer : "bottom";
  const fh = f === "none" ? 0 : footH;
  if (f === "top") return { head: { y: 0, h: headH }, foot: { y: headH, h: fh }, body: { y: headH + fh, h: Math.max(0, gh - headH - fh) } };
  return { head: { y: 0, h: headH }, foot: { y: gh - fh, h: fh }, body: { y: headH, h: Math.max(0, gh - headH - fh) } };
}

// Lebar footer untuk n tombol (px GUI)
export const footerWidth = (n, colW = BLOCK_W) => FOOTER_W[n] || colW;

// Kisi GUI layar: k = piksel perangkat per px GUI (bulat), gw/gh = ukuran GUI, ox0/oy0 = geseran agar kisi di tengah.
// minGuiW = lebar GUI minimum agar kolom + bilah gulir muat; k diturunkan sampai muat.
export function frameFor(w, h, guiSetting, minGuiW) {
  const dpr = window.devicePixelRatio || 1;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  let k = guiScale(w, h, dpr, guiSetting);
  while (k > 1 && minGuiW * k > W) k--;
  const gw = Math.floor(W / k), gh = Math.floor(H / k);
  return { dpr, W, H, k, gw, gh, ox0: Math.floor((W - gw * k) / 2), oy0: Math.floor((H - gh * k) / 2) };
}

// Pecah teks per kata agar tiap baris <= maxW px GUI (dipakai tooltip)
export function wrap(text, maxW) {
  const lines = [];
  let cur = "";
  for (const word of String(text).split(" ")) {
    const next = cur ? cur + " " + word : word;
    if (cur && textWidth(next) > maxW) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
