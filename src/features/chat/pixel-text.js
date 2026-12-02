import { FONT_PX, colorOf, shadowOf } from "./chat-config.js";

// Teks pixel-art tajam untuk Mojangles. Huruf TIDAK digambar oleh mesin teks peramban di ukuran akhir (itu yang membuat buram:
// tepi huruf Mojangles jatuh di setengah piksel, dan posisi/ukuran CSS pecahan membuatnya makin kabur). Sebagai gantinya tiap huruf
// digambar sekali pada resolusi 8x, tiap piksel GUI diambil dari titik tengahnya (hidup/mati, tanpa anti-alias), lalu disimpan
// sebagai topeng 1-bit. Baris teks disusun dari topeng itu pada kisi piksel GUI bulat dan diperbesar kelipatan bulat
// (image-rendering: pixelated), jadi tepi huruf selalu setajam Minecraft asli.
const S = 8;              // faktor resolusi sampling
const BASELINE = 8;       // baris baseline dalam sel: huruf kapital baris 1-7, ekor huruf baris 8, bayangan +1
const CELL_H = 10;        // tinggi sel glyph (px GUI)
const BEARING = 0.5;      // Mojangles: sisi kiri tiap huruf 50/1000 em = 0,5 px GUI; digeser agar tepi pas di kisi

export const PIXELATED = "image-rendering:pixelated;image-rendering:crisp-edges;";

const cache = new Map();  // huruf -> { adv, w, a }
const rgbCache = new Map();
let hi = null;

function fontReady() {
  try { return !document.fonts || document.fonts.check(`${FONT_PX}px Mojangles`); } catch (err) { return true; }
}

function glyph(ch) {
  let g = cache.get(ch);
  if (g) return g;
  if (!hi) hi = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const font = `${FONT_PX * S}px Mojangles, monospace`;
  hi.font = font;
  const adv = Math.max(1, Math.round(hi.measureText(ch).width / S)); // lebar maju (px GUI bulat)
  const w = adv + 1;                                                   // +1 kolom untuk bayangan
  const cv = hi.canvas;
  cv.width = w * S; cv.height = CELL_H * S;                            // ukuran berubah = state canvas reset
  hi.font = font; hi.textBaseline = "alphabetic"; hi.fillStyle = "#000";
  hi.fillText(ch, -BEARING * S, BASELINE * S);
  const px = hi.getImageData(0, 0, cv.width, cv.height).data;
  const a = new Uint8Array(w * CELL_H), half = S >> 1;
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < w; x++) a[y * w + x] = px[((y * S + half) * cv.width + x * S + half) * 4 + 3] >= 128 ? 1 : 0;
  }
  g = { adv, w, a };
  if (fontReady()) cache.set(ch, g); // font cadangan (belum termuat) tidak boleh dikunci di cache
  return g;
}

// Lebar maju satu huruf (px GUI, bulat)
export function advance(ch) {
  return glyph(ch).adv;
}

// Lebar teks (px GUI)
export function textWidth(text) {
  let n = 0;
  for (const ch of String(text)) n += glyph(ch).adv;
  return n;
}

// Lebar segmen [{ text, bold? }] (px GUI). Huruf bold lebih lebar 1 px, seperti Minecraft.
export function segsWidth(segs) {
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    const b = segs[i].bold ? 1 : 0;
    for (const ch of String(segs[i].text)) n += glyph(ch).adv + b;
  }
  return n;
}

function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; rgbCache.set(hex, c); }
  return c;
}

function stamp(d, w, h, g, x0, y0, c) {
  for (let y = 0; y < CELL_H; y++) {
    const yy = y0 + y;
    if (yy < 0 || yy >= h) continue;
    for (let x = 0; x < g.w; x++) {
      if (!g.a[y * g.w + x]) continue;
      const xx = x0 + x;
      if (xx < 0 || xx >= w) continue;
      const i = (yy * w + xx) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
}

// Garis 1 px (untuk garis bawah): kolom x0..x1-1 pada baris y
function hline(d, w, h, x0, x1, y, c) {
  if (y < 0 || y >= h) return;
  for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
    const i = (y * w + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
}

const scratchCache = new Map();   // "w x h" -> ImageData siap pakai (dikosongkan tiap dipakai)
function scratch(w, h) {
  const key = w * 4096 + h;
  let img = scratchCache.get(key);
  if (!img) {
    if (scratchCache.size >= 48) scratchCache.clear();
    img = new ImageData(w, h);
    scratchCache.set(key, img);
  } else img.data.fill(0);
  return img;
}

// segs: [{ text, color, bold?, underline? }] -> menggambar ke canvas berukuran w x h (px GUI, 1 piksel canvas = 1 piksel GUI).
// x0 = geseran awal (negatif = teks tergulir ke kiri); after(imageData) = hook untuk menambah piksel (mis. kursor);
// shadow = false untuk teks tanpa bayangan (label container Minecraft).
// Tampilkan canvas dengan CSS berukuran w*k x h*k (k bulat) dan PIXELATED.
export function drawSegs(canvas, segs, w, h, x0 = 0, after = null, shadow = true) {
  // Ukuran sama = canvas dan ImageData dipakai ulang (putImageData menimpa semua piksel termasuk alfa, jadi tidak perlu
  // mengosongkan canvas). Mengubah canvas.width membuang dan membuat ulang buffer, mahal bila terjadi puluhan kali per detik.
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const img = scratch(w, h), d = img.data, items = [], lines = [];
  let x = x0;
  for (let s = 0; s < segs.length; s++) {
    const hex = colorOf(segs[s].color), ink = rgb(hex), sh = rgb(shadowOf(hex)), bold = !!segs[s].bold, xs = x;
    for (const ch of String(segs[s].text)) {
      const g = glyph(ch);
      items.push({ g, x, ink, sh, bold });
      x += g.adv + (bold ? 1 : 0);   // bold: huruf digambar dua kali bergeser 1 px, lebar maju +1 (Minecraft)
    }
    if (segs[s].underline && x > xs) lines.push({ x0: xs, x1: x, ink, sh });
  }
  if (shadow) {   // bayangan dulu
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      stamp(d, w, h, it.g, it.x + 1, 1, it.sh);
      if (it.bold) stamp(d, w, h, it.g, it.x + 2, 1, it.sh);
    }
    for (let i = 0; i < lines.length; i++) hline(d, w, h, lines[i].x0, lines[i].x1 + 1, BASELINE + 1, lines[i].sh);
  }
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    stamp(d, w, h, it.g, it.x, 0, it.ink);
    if (it.bold) stamp(d, w, h, it.g, it.x + 1, 0, it.ink);
  }
  for (let i = 0; i < lines.length; i++) hline(d, w, h, lines[i].x0 - 1, lines[i].x1, BASELINE, lines[i].ink);   // garis bawah: tepat di bawah huruf kapital, mulai 1 px di kiri (Minecraft)
  if (after) after(img);
  canvas.getContext("2d").putImageData(img, 0, 0);
  return canvas;
}
