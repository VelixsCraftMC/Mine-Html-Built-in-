import { drawSegs, segsWidth, PIXELATED } from "../features/chat/pixel-text.js";
import { wrapSegs } from "../features/placeholders/wrap-segs.js";
import { UiElement } from "./ui-element.js";
import { LINE_H } from "./ui-metrics.js";

// Teks dengan penanda ringan: **tebal**  __garis bawah__  (bisa bersarang, mis. **__keduanya__**). Tanda \* dan \_ = huruf biasa.
// base = { color?, bold?, underline? }: gaya awal seluruh teks. Hasil: segmen [{ text, color, bold?, underline? }] untuk drawSegs.
export function richText(input, base = {}) {
  const s = String(input), out = [], color = base.color || "white";
  let bold = !!base.bold, ul = !!base.underline, buf = "";
  const flush = () => {
    if (!buf) return;
    const seg = { text: buf, color };
    if (bold) seg.bold = true;
    if (ul) seg.underline = true;
    out.push(seg);
    buf = "";
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i], two = s.substr(i, 2);
    if (c === "\\" && (s[i + 1] === "*" || s[i + 1] === "_")) { buf += s[i + 1]; i++; continue; }
    if (two === "**") { flush(); bold = !bold; i++; continue; }
    if (two === "__") { flush(); ul = !ul; i++; continue; }
    buf += c;
  }
  flush();
  return out;
}

// Teks statis, otomatis dipotong per kata sesuai lebar kolom. Opsi:
//   text | segs   teks (dengan penanda richText) atau segmen siap pakai          color, bold, underline   gaya dasar
//   align         "center" (bawaan) | "left"                                      tip, note   tooltip bila ditahan / diarahkan
export class UiLabel extends UiElement {
  constructor(o = {}) {
    super(o);
    this.segs = o.segs || richText(o.text == null ? "" : o.text, o);
    this.align = o.align || "center";
    this.lines = [];
    this.cvs = [];
    this.drawn = false;
    this.k = 1; this.px = 0; this.py = 0;
    this.tipTarget = o.tip ? { enabled: true, tip: o.tip, note: o.note || null, slidable: false, lit() {}, tap() {} } : null;
  }

  measure(w) {
    this.lines = wrapSegs(this.segs, w);
    this.h = this.lines.length * LINE_H;
    this.drawn = false;
    if (this.shown) { this.build(); this.layout(); }
  }

  // Satu kanvas per baris; digambar saat pertama tampil (elemen di luar layar tidak memakai kanvas)
  build() {
    const cvs = this.cvs, lines = this.lines;
    while (cvs.length < lines.length) {
      const cv = document.createElement("canvas");
      cv.style.cssText = `position:absolute;display:none;pointer-events:none;${PIXELATED}`;
      this.layer.appendChild(cv);
      cvs.push(cv);
    }
    while (cvs.length > lines.length) { const cv = cvs.pop(); if (cv.parentNode) cv.parentNode.removeChild(cv); }
    if (this.drawn) return;
    for (let i = 0; i < lines.length; i++) drawSegs(cvs[i], lines[i], segsWidth(lines[i]) + 2, LINE_H);
    this.drawn = true;
  }

  place(k, px, py) {
    this.k = k; this.px = px; this.py = py;
    if (this.shown) this.layout();
  }

  layout() {
    const k = this.k;
    for (let i = 0; i < this.cvs.length; i++) {
      const cv = this.cvs[i], lw = segsWidth(this.lines[i]), s = cv.style;
      s.left = (this.px + (this.align === "left" ? 0 : Math.floor((this.w - lw) / 2) * k)) + "px";
      s.top = (this.py + i * LINE_H * k) + "px";
      s.width = cv.width * k + "px"; s.height = LINE_H * k + "px";
    }
  }

  show(on) {
    if (on === this.shown) return;
    this.shown = on;
    if (on) { this.build(); this.layout(); }
    for (let i = 0; i < this.cvs.length; i++) this.cvs[i].style.display = on ? "block" : "none";
  }

  target(gx, gy) {
    return this.tipTarget && gx >= 0 && gy >= 0 && gy < this.h ? this.tipTarget : null;
  }

  dispose() {
    for (const cv of this.cvs) if (cv.parentNode) cv.parentNode.removeChild(cv);
    this.cvs = []; this.lines = []; this.tipTarget = null;
    super.dispose();
  }
}
