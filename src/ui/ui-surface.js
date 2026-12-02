import { UiElement } from "./ui-element.js";
import { preloadWidgets } from "./ui-draw.js";
import { BLOCK_W, ROW_GAP, LIST_PAD, BAR_W, BAR_GAP } from "./ui-metrics.js";

const HOLD_MS = 380;    // tahan jari selama ini = tooltip muncul (dan ketukan dibatalkan)
const HOVER_MS = 450;   // mouse diam di atas widget selama ini = tooltip muncul
const MOVE_PX = 6;      // geser lebih dari ini (px CSS) = bukan ketukan lagi
const CULL_MARGIN = 0.5;   // elemen yang jaraknya lebih dari setengah tinggi layar dari area lihat disembunyikan

// Permukaan sentuh: menyusun elemen (UiElement) berderet vertikal di tengah, menggulirnya, dan meneruskan sentuhan.
// Dipakai untuk isi screen (bergulir) dan footer (tanpa gulir, rata tengah vertikal). Semua sentuhan ditangani di SATU elemen
// (viewport): geser vertikal = gulir, geser mendatar di atas slider = atur slider, ketuk = aksi, tahan / arahkan mouse = tooltip.
// Kanvas elemen tidak menangkap sentuhan. Elemen yang jauh di luar layar disembunyikan dan baru digambar saat mendekat.
// o = { colW, pad, gap, valign: "top" | "center", bar: tampilkan bilah gulir, tip(target, clientX, clientY), hideTip() }
export class UiSurface {
  constructor(parent, o = {}) {
    this.o = Object.assign({ colW: BLOCK_W, pad: LIST_PAD, gap: ROW_GAP, valign: "top", bar: true, tip: null, hideTip: null }, o);
    const vp = this.vp = document.createElement("div");
    vp.style.cssText = "position:absolute;left:0;overflow:hidden;touch-action:none;pointer-events:auto;user-select:none;-webkit-user-select:none;";
    const content = this.content = document.createElement("div");
    content.style.cssText = "position:absolute;left:0;top:0;width:100%;";
    const track = this.track = document.createElement("div");
    track.style.cssText = "position:absolute;top:0;background:#000;pointer-events:none;display:none;";
    const thumb = this.thumb = document.createElement("div");
    thumb.style.cssText = "position:absolute;left:0;width:100%;background:#c6c6c6;";
    track.appendChild(thumb);
    vp.append(content, track);
    parent.appendChild(vp);

    this.items = [];
    this.laid = false;
    this.scroll = 0; this.k = 1; this.ox0 = 0; this.gw = 0; this.left = 0; this.colW = 0; this.viewH = 0; this.contentH = 0;
    this.drag = null; this.lit = null; this.hov = null; this.timer = 0; this.mx = 0; this.my = 0;
    this.rc = null;     // getBoundingClientRect viewport di-cache (tiap pointermove membacanya = memaksa layout ulang); dibuang saat sentuhan baru / layout
    this.want = null; this.raf = 0;   // gulir dari geseran jari: dihimpun, diterapkan sekali per frame
    preloadWidgets(() => this.refresh(true));

    this.onDown = e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      this.rc = null; this.flush();
      const p = this.rel(e), h = this.hit(p.x, p.y);
      this.drag = { id: e.pointerId, x: p.x, y: p.y, s: this.scroll, mode: null, h, tip: false, cx: e.clientX, cy: e.clientY };
      try { vp.setPointerCapture(e.pointerId); } catch (err) { /* tidak didukung */ }
      this.light(h);
      this.arm(h, HOLD_MS);
      e.preventDefault();
    };
    this.onMove = e => {
      const d = this.drag, p = this.rel(e);
      this.mx = e.clientX; this.my = e.clientY;
      if (d && d.id === e.pointerId) {
        d.cx = e.clientX; d.cy = e.clientY;
        const dx = p.x - d.x, dy = p.y - d.y, T = MOVE_PX * (window.devicePixelRatio || 1);
        if (!d.mode && (Math.abs(dx) > T || Math.abs(dy) > T)) {
          d.mode = d.h && d.h.t.slidable && Math.abs(dx) >= Math.abs(dy) ? "slide" : "scroll";
          this.disarm();
          if (d.mode === "scroll") this.light(null);
        }
        if (d.mode === "slide") d.h.t.drag(this.relX(p.x, d.h.el));
        else if (d.mode === "scroll") this.scrollSoon(d.s - dy);
      } else if (e.pointerType === "mouse") {
        const h = this.hit(p.x, p.y);
        if ((h && h.t) !== (this.hov && this.hov.t)) { this.hov = h; this.light(h); this.disarm(); this.arm(h, HOVER_MS); }
      }
    };
    this.onUp = e => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.flush();
      this.drag = null;
      this.disarm();
      this.light(e.pointerType === "mouse" ? this.hov : null);
      if (!d.mode && !d.tip && d.h) {   // ketukan (bukan geser, bukan tooltip)
        const p = this.rel(e), h = this.hit(p.x, p.y);
        if (h && h.t === d.h.t) h.t.tap(this.relX(p.x, h.el));
      }
      this.commit();
    };
    this.onCancel = e => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      this.drag = null; this.disarm(); this.light(null);
      this.commit();
    };
    this.onLeave = e => {
      if (e.pointerType !== "mouse" || this.drag) return;
      this.hov = null; this.light(null); this.disarm();
    };
    this.onWheel = e => {
      e.preventDefault();
      this.flush();
      this.setScroll(this.scroll + (e.deltaMode === 1 ? e.deltaY * 20 : e.deltaY) * (window.devicePixelRatio || 1));
    };
    vp.addEventListener("pointerdown", this.onDown);
    vp.addEventListener("pointermove", this.onMove);
    vp.addEventListener("pointerup", this.onUp);
    vp.addEventListener("pointercancel", this.onCancel);
    vp.addEventListener("pointerleave", this.onLeave);
    vp.addEventListener("wheel", this.onWheel, { passive: false });
  }

  // Mengganti seluruh isi (elemen lama dibuang). Boleh dipanggil kapan saja, termasuk sebelum layar pertama kali ditata.
  set(list) {
    this.disarm(); this.light(null);
    this.drag = null; this.hov = null;
    for (const el of this.items) el.dispose();
    this.items = [];
    for (const el of list) this.add(el, false);
    if (this.laid) this.rebuild();
  }

  add(el, rebuild = true) {
    if (!(el instanceof UiElement)) throw new Error("[UiSurface] bukan UiElement: " + el);
    el.mount(this.content);
    this.items.push(el);
    if (rebuild && this.laid) this.rebuild();
    return el;
  }

  // f = { k, ox0, oy0, gw, top, bottom }: k piksel perangkat per px GUI, ox0/oy0 geseran kisi GUI, top/bottom batas area (px GUI)
  layout(f) {
    this.k = f.k; this.ox0 = f.ox0; this.gw = f.gw;
    const bar = this.o.bar ? BAR_W + BAR_GAP : 0;
    this.colW = Math.max(20, Math.min(this.o.colW, f.gw - 2 * bar));
    this.left = Math.floor((f.gw - this.colW) / 2);
    this.viewGui = f.bottom - f.top;
    this.viewH = this.viewGui * f.k;
    const s = this.vp.style;
    s.top = (f.oy0 + f.top * f.k) + "px";
    s.width = (f.ox0 * 2 + f.gw * f.k) + "px";
    s.height = this.viewH + "px";
    this.laid = true;
    this.rc = null;
    this.rebuild();
  }

  // Gulir dari geseran jari: nilai terakhir diterapkan sekali per frame (event pointermove bisa 120 Hz+, cull + gaya cukup sekali)
  scrollSoon(v) {
    this.want = v;
    if (this.raf) return;
    if (typeof requestAnimationFrame !== "function") { this.flush(); return; }
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.flush(); });
  }

  flush() {
    if (this.want === null || !this.items) return;
    const v = this.want;
    this.want = null;
    this.setScroll(v);
  }

  // Menyusun ulang posisi semua elemen (data saja + posisi CSS; kanvas hanya dibuat untuk yang tampil)
  rebuild() {
    const k = this.k, items = this.items, pad = this.o.pad, gap = this.o.gap;
    let y = pad;
    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      el.w = el.reqW ? Math.min(el.reqW, this.colW) : this.colW;
      el.dx = Math.floor((this.colW - el.w) / 2);
      el.measure(el.w);
      if (i > 0) y += gap;
      y += el.before;
      el.y = y;
      y += el.h + el.after;
    }
    let total = y + pad;
    if (this.o.valign === "center" && total < this.viewGui) {
      const shift = Math.floor((this.viewGui - total) / 2);
      for (const el of items) el.y += shift;
      total = this.viewGui;
    }
    for (const el of items) el.place(k, this.ox0 + (this.left + el.dx) * k, el.y * k);
    this.contentH = total * k;
    this.content.style.height = this.contentH + "px";
    this.setScroll(this.scroll);
  }

  // Tampilkan elemen di dekat area lihat, sembunyikan sisanya
  cull() {
    const k = this.k, lo = this.scroll - this.viewH * CULL_MARGIN, hi = this.scroll + this.viewH * (1 + CULL_MARGIN), items = this.items;
    for (let i = 0; i < items.length; i++) {
      const el = items[i], top = el.y * k, vis = top + el.h * k >= lo && top <= hi;
      if (vis !== el.shown) el.show(vis);
    }
  }

  refresh(force) { for (const el of this.items) if (el.shown) el.redraw(!!force); }

  // Menerapkan nilai slider berat yang tertunda (satu kali per sentuhan)
  commit() {
    if (!this.items) return;   // ketukan tadi menutup/mengganti screen (mis. tombol Done): surface sudah dibuang
    for (const el of this.items) if (el.commit) el.commit();
    this.refresh(false);
  }

  hit(px, py) {
    const k = this.k, gx = (px - this.ox0) / k - this.left, gy = (py + this.scroll) / k, items = this.items;
    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      if (!el.shown || gy < el.y || gy >= el.y + el.h || gx < el.dx || gx >= el.dx + el.w) continue;
      const t = el.target(gx - el.dx, gy - el.y);
      return t ? { t, el } : null;
    }
    return null;
  }

  relX(px, el) { return (px - this.ox0) / this.k - this.left - el.dx; }

  rel(e) {
    const r = this.rc || (this.rc = this.vp.getBoundingClientRect()), d = window.devicePixelRatio || 1;
    return { x: (e.clientX - r.left) * d, y: (e.clientY - r.top) * d };
  }

  light(h) {
    const t = h ? h.t : null;
    if (this.lit === t) return;
    const old = this.lit;
    this.lit = t;
    if (old) old.lit(false);
    if (t) t.lit(true);
  }

  // Tooltip: dipasang timer; batal bila jari bergeser/dilepas atau mouse pindah
  arm(h, ms) {
    this.disarm();
    if (!h || !h.t.tip || !this.o.tip) return;
    this.timer = setTimeout(() => {
      this.timer = 0;
      const d = this.drag;
      if (d ? (d.mode || !d.h || d.h.t !== h.t) : !this.hov || this.hov.t !== h.t) return;
      if (d) d.tip = true;
      this.o.tip(h.t, d ? d.cx : this.mx, d ? d.cy : this.my);
    }, ms);
  }

  disarm() {
    if (this.timer) { clearTimeout(this.timer); this.timer = 0; }
    if (this.o.hideTip) this.o.hideTip();
  }

  setScroll(v) {
    const max = Math.max(0, this.contentH - this.viewH);
    v = Math.round(Math.min(max, Math.max(0, v)));
    this.want = null;
    this.scroll = v;
    this.content.style.transform = `translate3d(0,${-v}px,0)`;
    this.cull();
    const tr = this.track.style;
    if (max <= 0 || !this.o.bar) { tr.display = "none"; return; }
    const k = this.k, th = Math.max(8 * k, Math.round(this.viewH * this.viewH / this.contentH));
    tr.display = "block";
    tr.left = (this.ox0 + Math.min(this.gw - BAR_W - 1, this.left + this.colW + BAR_GAP) * k) + "px";
    tr.width = BAR_W * k + "px"; tr.height = this.viewH + "px";
    this.thumb.style.height = th + "px";
    this.thumb.style.top = Math.round(v / max * (this.viewH - th)) + "px";
  }

  dispose() {
    this.disarm();
    if (this.raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.raf);
    this.raf = 0; this.want = null;
    const vp = this.vp;
    vp.removeEventListener("pointerdown", this.onDown);
    vp.removeEventListener("pointermove", this.onMove);
    vp.removeEventListener("pointerup", this.onUp);
    vp.removeEventListener("pointercancel", this.onCancel);
    vp.removeEventListener("pointerleave", this.onLeave);
    vp.removeEventListener("wheel", this.onWheel);
    for (const el of this.items) el.dispose();
    if (vp.parentNode) vp.parentNode.removeChild(vp);
    this.vp = this.content = this.track = this.thumb = this.items = this.drag = this.lit = this.hov = this.o = null;
  }
}
