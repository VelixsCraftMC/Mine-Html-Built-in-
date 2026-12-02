import { drawSegs, textWidth } from "../../features/chat/pixel-text.js";

// Potong teks dengan "..." agar muat maxW px GUI
export function fit(text, maxW) {
  if (textWidth(text) <= maxW) return text;
  let s = text;
  while (s.length > 1 && textWidth(s + "...") > maxW) s = s.slice(0, -1);
  return s + "...";
}

// Kanvas teks 1 baris (1 piksel kanvas = 1 px GUI). Warna: nama chat atau "#rrggbb".
export function textCanvas(text, color) {
  return drawSegs(document.createElement("canvas"), [{ text, color }], textWidth(text) + 1, 10);
}

// Gambar teks ke konteks 2D g di (x, y) = pojok kiri-atas sel teks
export function put(g, text, color, x, y) {
  g.drawImage(textCanvas(text, color), x, y);
}

// Tautan: teks berwarna + garis bawah (1 px di bawah garis dasar) beserta bayangannya. Mengembalikan kanvas (lebar teks + 2, tinggi 11).
export function linkCanvas(text, color) {
  const tw = textWidth(text), cv = document.createElement("canvas");
  cv.width = tw + 2; cv.height = 11;
  const g = cv.getContext("2d");
  g.drawImage(textCanvas(text, color), 0, 0);
  g.fillStyle = "#121f3e"; g.fillRect(1, 9, tw, 1);   // bayangan garis (warna / 4)
  g.fillStyle = color; g.fillRect(0, 8, tw, 1);
  return cv;
}
