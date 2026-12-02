import { DOLL } from "./panel-layout.js";

// Bagian skin 64x64 yang dipakai: [sx, sy, w, h, dx, dy]. Boneka = tampak depan, 16 x 32 piksel skin.
const BASE = [[8, 8, 8, 8, 4, 0], [20, 20, 8, 12, 4, 8], [44, 20, 4, 12, 0, 8], [36, 52, 4, 12, 12, 8], [4, 20, 4, 12, 4, 20], [20, 52, 4, 12, 8, 20]];
const OVER = [[40, 8, 8, 8, 4, 0], [20, 36, 8, 12, 4, 8], [44, 36, 4, 12, 0, 8], [52, 52, 4, 12, 12, 8], [4, 36, 4, 12, 4, 20], [4, 52, 4, 12, 8, 20]];
const SCALE = 36 / 32;   // tinggi boneka 36 px GUI di dalam kotak hitam 43 px, mendekati ukuran Minecraft

// Lengan slim lebarnya 3 px (bukan 4): lebar sumber dikurangi 1; lengan kanan (indeks 2) tetap menempel ke badan di sisi dalam,
// lengan kiri (indeks 3) bergeser 1 px ke kiri.
function slimPart(p, i) {
  if (i === 2) return [p[0], p[1], 3, p[3], p[4] + 1, p[5]];
  if (i === 3) return [p[0], p[1], 3, p[3], p[4], p[5]];
  return p;
}

// Menggambar pemain (tampak depan, skin + lapisan luar) ke kanvas DOLL.w x DOLL.h px GUI. slim = lengan 3 px.
// Skin HD (kelipatan 64 px) didukung lewat faktor skala.
export function drawDoll(cv, skin, slim = false) {
  cv.width = DOLL.w; cv.height = DOLL.h;
  const g = cv.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  if (!skin || !skin.width) return;
  const modern = skin.height >= skin.width, n = skin.width / 64;
  const ox = Math.round((DOLL.w - 16 * SCALE) / 2), oy = 4;
  const put = (p, i) => {
    const [sx, sy, w, h, dx, dy] = slim ? slimPart(p, i) : p;
    g.drawImage(skin, sx * n, sy * n, w * n, h * n, ox + dx * SCALE, oy + dy * SCALE, w * SCALE, h * SCALE);
  };
  BASE.forEach((p, i) => put(modern || (i !== 3 && i !== 5) ? p : (i === 3 ? BASE[2].slice(0, 4).concat(p.slice(4)) : BASE[4].slice(0, 4).concat(p.slice(4))), i));
  if (modern) OVER.forEach(put);
}
