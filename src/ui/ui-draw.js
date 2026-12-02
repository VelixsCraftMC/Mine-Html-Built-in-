import { drawSegs, textWidth } from "../features/chat/pixel-text.js";
import { sprite, drawNineSlice } from "../screens/pause/menu-sprites.js";
import { BTN_H } from "./ui-metrics.js";

export const HANDLE_W = 8;   // lebar gagang slider (px GUI)
const NAMES = ["button", "button_disabled", "button_highlighted", "slider", "slider_highlighted", "slider_handle", "slider_handle_highlighted"];
const textCache = new Map();   // kanvas teks jadi per (teks, warna, lebar): menggambar ulang widget tidak membuat kanvas baru

// Memuat semua tekstur widget; cb dipanggil tiap tekstur siap (untuk menggambar ulang)
export function preloadWidgets(cb) {
  for (const n of NAMES) sprite("widget/" + n, cb);
}

// Menggambar satu widget ke kanvas w x 20 (1 piksel = 1 px GUI).
// st = { label, enabled, lit, frac }: frac = posisi gagang 0..1 untuk slider, null untuk tombol biasa.
// Disabled: tekstur tombol disabled (tombol) atau slider tanpa sorot dengan gagang pudar (slider), teks abu-abu.
export function drawWidget(cv, w, st) {
  const g = cv.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, BTN_H);
  const lit = st.enabled && st.lit, isSlider = st.frac !== null;
  const base = sprite("widget/" + (isSlider ? (lit ? "slider_highlighted" : "slider") : (!st.enabled ? "button_disabled" : lit ? "button_highlighted" : "button")));
  if (base.ready) drawNineSlice(g, base.img, w, BTN_H);
  else { g.fillStyle = isSlider ? "#222" : "#6f6f6f"; g.fillRect(0, 0, w, BTN_H); }
  if (isSlider) {
    const h = sprite("widget/" + (lit ? "slider_handle_highlighted" : "slider_handle"));
    if (h.ready) {
      g.save();
      if (!st.enabled) g.globalAlpha = 0.45;
      g.translate(Math.round(st.frac * (w - HANDLE_W)), 0);
      drawNineSlice(g, h.img, HANDLE_W, BTN_H);
      g.restore();
    }
  }
  const cw = Math.min(textWidth(st.label) + 1, w - 4);   // teks terlalu panjang dipotong di tepi, seperti Minecraft
  const color = st.enabled ? "#ffffff" : "#a0a0a0", key = st.label + "|" + color + "|" + cw;
  let t = textCache.get(key);
  if (!t) {
    if (textCache.size > 300) textCache.clear();
    t = drawSegs(document.createElement("canvas"), [{ text: st.label, color }], cw, 10);
    textCache.set(key, t);
  }
  g.drawImage(t, Math.floor((w - cw) / 2), 5);
}
