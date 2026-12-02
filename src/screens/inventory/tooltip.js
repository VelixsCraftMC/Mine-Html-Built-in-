import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";

const LINE_H = 10;       // tinggi satu baris teks (px GUI)
const TITLE_GAP = 2;     // jarak ekstra setelah judul (baris pertama), seperti Minecraft
const PAD = 3;           // ruang antara bingkai dan teks (atas/bawah)
const MAX_LINES = 4;

// Tooltip ala Minecraft (latar ungu-hitam, bingkai ungu). Dibuat sekali, dipindah-pindah.
// Isi = string, atau daftar baris: [{ text, color }]. Baris pertama = nama (putih), baris berikutnya mis. nama tab (biru).
export class Tooltip {
  constructor(parent) {
    const el = this.el = document.createElement("div");
    el.style.cssText = `position:absolute;left:0;top:0;display:none;pointer-events:none;z-index:21;${PIXELATED}`;
    this.bg = document.createElement("canvas");
    this.bg.style.cssText = `position:absolute;left:0;top:0;${PIXELATED}`;
    el.appendChild(this.bg);
    this.lines = [];
    for (let i = 0; i < MAX_LINES; i++) {
      const c = document.createElement("canvas");
      c.style.cssText = `position:absolute;left:4px;${PIXELATED}`;
      el.appendChild(c);
      this.lines.push(c);
    }
    parent.appendChild(el);
    this.shown = "";
    this.w = 0;
    this.h = 0;
  }

  build(rows) {
    let tw = 0;
    for (const r of rows) tw = Math.max(tw, textWidth(r.text));
    const gap = rows[0] && rows[0].flat ? 0 : TITLE_GAP;   // flat: semua baris sama rapat (teks penjelasan)
    const w = this.w = tw + 8, h = this.h = PAD * 2 + LINE_H + (rows.length - 1) * LINE_H + (rows.length > 1 ? gap : 0);
    for (let i = 0; i < MAX_LINES; i++) {
      const c = this.lines[i], r = rows[i];
      c.style.display = r ? "block" : "none";
      if (!r) continue;
      const lw = textWidth(r.text) + 1;
      drawSegs(c, [{ text: r.text, color: r.color || "white" }], lw, LINE_H);
      c.style.width = lw + "px"; c.style.height = LINE_H + "px";
      c.style.top = (PAD + i * LINE_H + (i > 0 ? gap : 0)) + "px";
    }
    const bg = this.bg, g = (bg.width = w, bg.height = h, bg.getContext("2d"));
    g.fillStyle = "rgba(16,0,16,0.94)";
    g.fillRect(1, 0, w - 2, h); g.fillRect(0, 1, w, h - 2);
    for (let i = 1; i < h - 1; i++) {   // bingkai dalam: gradasi ungu terang -> gelap
      const t = (i - 1) / (h - 3);
      g.fillStyle = `rgba(${Math.round(80 - 40 * t)},0,${Math.round(255 - 128 * t)},0.31)`;
      g.fillRect(1, i, 1, 1); g.fillRect(w - 2, i, 1, 1);
    }
    g.fillStyle = "rgba(80,0,255,0.31)"; g.fillRect(2, 1, w - 4, 1);
    g.fillStyle = "rgba(40,0,127,0.31)"; g.fillRect(2, h - 2, w - 4, 1);
    bg.style.width = w + "px"; bg.style.height = h + "px";
  }

  // content di (x, y) koordinat panel, dijepit ke bounds { minX, maxX, minY, maxY } (px GUI)
  show(content, x, y, b) {
    const rows = (typeof content === "string" ? [{ text: content }] : content).slice(0, MAX_LINES);
    const key = rows.map(r => (r.color || "") + ":" + r.text).join("\n");
    if (key !== this.shown) { this.shown = key; this.build(rows); }
    const px = Math.max(b.minX + 2, Math.min(b.maxX - this.w - 2, x));
    const py = Math.max(b.minY + 2, Math.min(b.maxY - this.h - 2, y));
    this.el.style.left = Math.round(px) + "px";
    this.el.style.top = Math.round(py) + "px";
    this.el.style.display = "block";
  }

  hide() {
    this.el.style.display = "none";
  }

  dispose() {
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = this.bg = this.lines = null;
  }
}
