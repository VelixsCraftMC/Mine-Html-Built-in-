// Skala GUI tunggal untuk hotbar dan menu (px GUI = piksel tekstur Minecraft). Hasil = piksel PERANGKAT per px GUI, selalu bulat,
// jadi pixel-art tetap tajam. setting (option.json -> guiScale): 0 = Auto, angka lain = skala tetap seperti opsi "GUI Scale" Minecraft.
// Auto = bilangan bulat terbesar yang masih memuat 240 x 190 px GUI (layar sentuh) atau 240 x 240 (mouse, aturan Minecraft).
const FIT_W = 240;
const FIT_H_TOUCH = 190;
const FIT_H_MOUSE = 240;

function coarse() {
  try { return !window.matchMedia || window.matchMedia("(pointer: coarse)").matches; } catch (err) { return true; }
}

export function guiScale(cssW, cssH, dpr, setting = 0) {
  const fixed = Math.round(setting);
  if (fixed >= 1) return fixed;
  const fitH = coarse() ? FIT_H_TOUCH : FIT_H_MOUSE;
  return Math.max(1, Math.min(Math.floor(Math.round(cssW * dpr) / FIT_W), Math.floor(Math.round(cssH * dpr) / fitH)));
}

// Skala layar berpanel besar (inventory kreatif dan container chest): satu rumus untuk keduanya, jadi ukurannya selalu sama.
// W, H = piksel perangkat. Dasar ukuran = chest terbesar (6 baris, 222 px GUI) dan lebar panel inventory + tombol X (233 px GUI).
// Auto (0): muat penuh; skala bulat dipakai bila hampir muat (sisa <= 10%, pixel-art tajam), kalau tidak skala dipecah supaya panel tidak kecil.
// setting >= 1: skala bulat itu, dibatasi agar panel masih muat.
const PANEL_NEED_W = 233, PANEL_NEED_H = 222;

export function panelScale(W, H, setting = 0) {
  const fit = Math.min(W / PANEL_NEED_W, H / PANEL_NEED_H), whole = Math.max(1, Math.floor(fit)), fixed = Math.round(setting);
  return fixed >= 1 ? Math.max(1, Math.min(fixed, whole)) : (whole >= fit * 0.9 ? whole : Math.max(1, fit * 0.97));
}
