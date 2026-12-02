import { advance } from "./pixel-text.js";

// Pemecah baris chat. Murni selain makeMeasure: lebar huruf disuntikkan lewat fungsi measure.
// parts: [{ text, color }]  ->  baris: [[{ text, color }, ...], ...]

// Pengukur lebar huruf (px GUI, bulat) dari renderer teks pixel, jadi sama persis dengan yang digambar
export function makeMeasure() {
  return ch => advance(ch);
}

// Memecah sebelum melewati maxW. Putus di spasi bila ada; kata yang lebih panjang dari satu baris diputus di tengah.
// indent = baris lanjutan diawali satu spasi (gaya Minecraft lama, terlihat di tangkapan layar chat Twitch/1.8).
export function wrapParts(parts, maxW, measure, indent = false) {
  const chars = [];
  for (let p = 0; p < parts.length; p++) {
    const color = parts[p].color;
    for (const ch of String(parts[p].text)) chars.push({ ch, color, w: ch === "\n" ? 0 : measure(ch) });
  }
  const spaceW = indent ? measure(" ") : 0;
  const ranges = [];
  let start = 0, width = 0, lastSpace = -1;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c.ch === "\n") {
      ranges.push([start, i]);
      start = i + 1; width = 0; lastSpace = -1;
      continue;
    }
    const limit = maxW - (ranges.length > 0 ? spaceW : 0);
    if (width + c.w > limit && i > start) {
      const end = lastSpace >= start ? lastSpace + 1 : i;
      ranges.push([start, end]);
      start = end; width = 0; lastSpace = -1;
      i = start - 1; // proses ulang dari awal baris baru
      continue;
    }
    width += c.w;
    if (c.ch === " ") lastSpace = i;
  }
  if (start < chars.length || ranges.length === 0) ranges.push([start, chars.length]);

  return ranges.map(([a, b], n) => {
    const segs = [];
    if (n > 0 && indent && b > a) segs.push({ text: " ", color: chars[a].color });
    for (let i = a; i < b; i++) {
      const last = segs[segs.length - 1];
      if (last && last.color === chars[i].color) last.text += chars[i].ch;
      else segs.push({ text: chars[i].ch, color: chars[i].color });
    }
    return segs;
  });
}
