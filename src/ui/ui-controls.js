import { PIXELATED } from "../features/chat/pixel-text.js";
import { UiElement } from "./ui-element.js";
import { drawWidget, HANDLE_W } from "./ui-draw.js";
import { BTN_H, BTN_GAP } from "./ui-metrics.js";

const MIN_CELL_W = 20;
const val = v => (typeof v === "function" ? v() : v);

// Satu widget di dalam baris: tombol atau slider (slider = definisi yang punya min dan max). Definisi:
//   label       teks tombol (string atau fungsi () => string; dihitung ulang tiap refresh)
//   onClick     aksi ketukan; tanpa onClick (dan bukan slider) = tombol disabled
//   enabled     true/false atau fungsi; bawaan: aktif bila ada aksi          selected  tombol pilihan: tampil sorot selama terpilih
//   w | flex    lebar tetap (px GUI), atau bagian dari sisa lebar baris (bawaan flex 1)
//   tip, note   tooltip saat ditahan / diarahkan; note = catatan abu-abu tambahan di bawahnya bila widget disabled
//   slider:     min, max, step?, value(), fmt(v) -> teks, set(v), deferred? (diterapkan saat jari dilepas, untuk slider berat)
class Cell {
  constructor(def) {
    this.def = def;
    this.isSlider = def.min != null && def.max != null;
    this.fixed = def.w || 0;
    this.flex = def.flex || 1;
    this.tip = def.tip || null;
    this.note = def.note || null;
    this.x = 0; this.cw = 0;
    this.litFlag = false; this.pend = null; this.key = ""; this.shown = false;
    this.cv = null;
  }

  get enabled() {
    const d = this.def, on = d.enabled !== undefined ? !!val(d.enabled) : (this.isSlider ? !!d.set : !!d.onClick);
    return on && (this.isSlider ? !!d.set : !!d.onClick);
  }

  get slidable() { return this.isSlider && this.enabled; }

  mount(layer) {
    const cv = this.cv = document.createElement("canvas");
    cv.height = BTN_H;
    cv.style.cssText = `position:absolute;display:none;pointer-events:none;${PIXELATED}`;
    layer.appendChild(cv);
  }

  // Lebar baru (px GUI): kanvas dibuat ulang ukurannya, gambar ditandai kedaluwarsa
  resize(cw) {
    if (cw === this.cw) return;
    this.cw = cw;
    this.cv.width = cw;
    this.key = "";
    if (this.shown) this.draw(true);   // mengubah lebar kanvas menghapus gambarnya
  }

  place(k, px, py) {
    const s = this.cv.style;
    s.left = (px + this.x * k) + "px"; s.top = py + "px";
    s.width = this.cw * k + "px"; s.height = BTN_H * k + "px";
  }

  show(on) {
    if (on === this.shown) return;
    this.shown = on;
    this.cv.style.display = on ? "block" : "none";
    if (on) this.draw(false);
  }

  draw(force) {
    if (!this.shown || !this.cv) return;
    const d = this.def, enabled = this.enabled;
    let label, frac = null;
    if (this.isSlider) {
      const v = this.pend !== null ? this.pend : d.value();
      label = d.fmt ? d.fmt(v) : String(v);
      frac = Math.max(0, Math.min(1, (v - d.min) / (d.max - d.min)));
    } else label = String(val(d.label) == null ? "" : val(d.label));
    const lit = this.litFlag || (!this.isSlider && !!val(d.selected));
    const key = label + "|" + enabled + "|" + lit + "|" + frac + "|" + this.cw;
    if (!force && key === this.key) return;
    this.key = key;
    drawWidget(this.cv, this.cw, { label, enabled, lit, frac });
  }

  lit(on) {
    if (on === this.litFlag) return;
    this.litFlag = on;
    this.draw(false);
  }

  // gx = titik sentuh relatif tepi kiri BARIS (px GUI)
  tap(gx) {
    if (!this.enabled) return;
    if (this.isSlider) this.drag(gx);
    else this.def.onClick();
  }

  // Slider: posisi jari -> nilai (dibulatkan ke step); deferred = hanya digambar, diterapkan di commit()
  drag(gx) {
    const d = this.def;
    if (!this.slidable) return;
    const t = Math.max(0, Math.min(1, (gx - this.x - HANDLE_W / 2) / (this.cw - HANDLE_W))), step = d.step || 1;
    const v = Math.max(d.min, Math.min(d.max, d.min + Math.round(t * (d.max - d.min) / step) * step));
    if (d.deferred) {
      if (v === (this.pend !== null ? this.pend : d.value())) return;
      this.pend = v;
      this.draw(false);
      return;
    }
    if (v === d.value()) return;
    d.set(v);
    this.draw(false);
  }

  commit() {
    if (this.pend === null) return;
    const v = this.pend;
    this.pend = null;
    if (v !== this.def.value()) this.def.set(v);
    this.draw(false);
  }

  dispose() {
    if (this.cv && this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    this.cv = null; this.def = null;
  }
}

// Satu baris widget: tombol, slider, atau campuran, dibagi rata atau menurut w/flex tiap widget.
//   new UiRow([{ label: "A", onClick }, { label: "B", onClick }], { w: 204, gap: 4 })
// o.w = lebar baris (bawaan selebar kolom), o.gap = jarak antar widget.
export class UiRow extends UiElement {
  constructor(defs, o = {}) {
    super(o);
    this.cells = defs.map(d => new Cell(d));
    this.gap = o.gap != null ? o.gap : BTN_GAP;
    this.h = BTN_H;
    this.k = 1; this.px = 0; this.py = 0;
  }

  mount(layer) {
    super.mount(layer);
    for (const c of this.cells) c.mount(layer);
  }

  // Bagi lebar: widget ber-w tetap dulu, sisa dibagi menurut flex (pembulatan kumulatif: jumlah lebar pas)
  measure(w) {
    const cells = this.cells, n = cells.length, gaps = this.gap * (n - 1);
    let fixed = 0, flexSum = 0;
    for (const c of cells) { if (c.fixed) fixed += c.fixed; else flexSum += c.flex; }
    const free = Math.max(0, w - gaps - fixed);
    let acc = 0, given = 0, x = 0;
    for (const c of cells) {
      let cw;
      if (c.fixed) cw = c.fixed;
      else { acc += c.flex; const upto = Math.round(free * acc / flexSum); cw = upto - given; given = upto; }
      c.x = x;
      c.resize(Math.max(MIN_CELL_W, cw));
      x += c.cw + this.gap;
    }
    this.h = BTN_H;
  }

  place(k, px, py) {
    this.k = k; this.px = px; this.py = py;
    for (const c of this.cells) c.place(k, px, py);
  }

  show(on) {
    if (on === this.shown) return;
    this.shown = on;
    for (const c of this.cells) c.show(on);
  }

  redraw(force) { for (const c of this.cells) c.draw(!!force); }

  target(gx, gy) {
    if (gy < 0 || gy >= BTN_H) return null;
    for (const c of this.cells) if (gx >= c.x && gx < c.x + c.cw) return c;
    return null;
  }

  commit() { for (const c of this.cells) c.commit(); }

  dispose() {
    for (const c of this.cells) c.dispose();
    this.cells = [];
    super.dispose();
  }
}
