import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { ScrollBox } from "./scroll-box.js";
import { drawRow, rowHeight, iconSize, rowWidth, ROW_X, LIST_PAD, INDENT } from "./mod-row.js";

const EMPTY = "No mods found";

// Daftar mod di panel kiri: baris-baris kanvas dalam ScrollBox. Ketuk baris = pilih; ketuk ikon mod induk (lencana angka) = buka/tutup
// anak-anaknya. Mouse: baris yang disorot menampilkan panah buka/tutup di atas ikon induk. cb = { onSelect(def), onToggle(id), isOpen(id) }.
export class ModList {
  constructor(stage, ctx, cb) {
    this.ctx = ctx; this.cb = cb;
    this.rows = []; this.cvs = []; this.sel = null; this.hover = -1; this.hoverIcon = false;
    this.g = null; this.w = 0;
    this.box = new ScrollBox(stage, (x, y) => this.tap(x, y), (x, y) => this.onHover(x, y));
  }

  // Ganti isi daftar; pilihan dipertahankan bila masih ada, kalau tidak baris pertama dipilih
  setRows(rows) {
    this.rows = rows;
    const keep = this.sel && rows.find(r => r.def === this.sel.def);
    this.sel = keep || rows[0] || null;
    this.hover = -1;
    if (this.g) this.render();
    return this.sel ? this.sel.def : null;
  }

  // g = { k, ox0, oy0 } (skala dan pojok kisi GUI, px perangkat); rect = { x, y, w, h } dalam px GUI
  layout(g, rect) {
    this.g = g; this.w = rect.w;
    this.box.place(g.ox0 + rect.x * g.k, g.oy0 + rect.y * g.k, rect.w * g.k, rect.h * g.k, g.k);
    this.render();
  }

  rowRect(i) {
    const r = this.rows[i], x = ROW_X + r.depth * INDENT;
    return { x, w: rowWidth(this.w) - r.depth * INDENT };
  }

  paint(i) {
    const row = this.rows[i], rr = this.rowRect(i), cv = this.cvs[i];
    const st = { selected: this.sel === row, hover: this.hover === i, iconHover: this.hover === i && this.hoverIcon, expanded: this.cb.isOpen(row.def.id) };
    const redraw = () => { if (this.cvs[i] === cv && this.rows[i] === row) this.paint(i); };
    drawRow(cv, row, rr.w, st, this.ctx, redraw);
  }

  render() {
    const { k } = this.g, box = this.box, h = rowHeight();
    box.clear();
    this.cvs = [];
    if (!this.rows.length) {
      const tw = textWidth(EMPTY), cv = drawSegs(document.createElement("canvas"), [{ text: EMPTY, color: "gray" }], tw + 1, 10);
      cv.style.cssText = `position:absolute;display:block;${PIXELATED}left:${Math.floor((this.w - tw) / 2) * k}px;top:${8 * k}px;width:${(tw + 1) * k}px;height:${10 * k}px;`;
      box.inner.appendChild(cv);
    }
    this.rows.forEach((row, i) => {
      const cv = document.createElement("canvas"), rr = this.rowRect(i);
      cv.style.cssText = `position:absolute;display:block;${PIXELATED}left:${rr.x * k}px;top:${(LIST_PAD + i * h) * k}px;width:${rr.w * k}px;height:${h * k}px;`;
      box.inner.appendChild(cv);
      this.cvs.push(cv);
      this.paint(i);
    });
    box.setContent((LIST_PAD * 2 + this.rows.length * h) * k);
  }

  // Baris dan apakah titiknya di atas ikon, dari koordinat isi (px perangkat)
  hit(x, y) {
    const { k } = this.g, h = rowHeight(), i = Math.floor((y - LIST_PAD * k) / (h * k));
    if (i < 0 || i >= this.rows.length) return null;
    const rel = x / k - this.rowRect(i).x;
    return { i, icon: rel >= 1 && rel < 1 + iconSize() };
  }

  tap(x, y) {
    const t = this.hit(x, y);
    if (!t) return;
    const def = this.rows[t.i].def;
    if (t.icon && this.rows[t.i].kids > 0) this.cb.onToggle(def.id);   // pemilik memanggil setRows lagi, jadi baris dicari ulang menurut mod
    const cur = this.rows.find(r => r.def === def);
    if (cur) this.select(cur);
  }

  select(row) {
    if (this.sel === row) return;
    const old = this.rows.indexOf(this.sel);
    this.sel = row;
    if (old >= 0) this.paint(old);
    const i = this.rows.indexOf(row);
    if (i >= 0) this.paint(i);
    this.cb.onSelect(row.def);
  }

  onHover(x, y) {
    const t = x === null ? null : this.hit(x, y), i = t ? t.i : -1, icon = !!(t && t.icon);
    if (i === this.hover && icon === this.hoverIcon) return;
    const old = this.hover;
    this.hover = i; this.hoverIcon = icon;
    if (old >= 0 && old < this.rows.length) this.paint(old);
    if (i >= 0) this.paint(i);
  }

  // Panah atas/bawah: pindah pilihan dan gulir agar terlihat
  move(delta) {
    if (!this.rows.length) return;
    const cur = Math.max(0, this.rows.indexOf(this.sel)), i = Math.max(0, Math.min(this.rows.length - 1, cur + delta));
    this.select(this.rows[i]);
    const { k } = this.g, h = rowHeight();
    this.box.reveal((LIST_PAD + i * h) * k - LIST_PAD * k, (LIST_PAD + (i + 1) * h) * k + LIST_PAD * k);
  }

  get selected() { return this.sel ? this.sel.def : null; }

  dispose() {
    this.box.dispose();
    this.box = this.rows = this.cvs = this.sel = this.ctx = this.cb = this.g = null;
  }
}
