// Kotak gulir untuk layar Mods: viewport terpotong + isi yang digeser. Semua ukuran dalam PIKSEL PERANGKAT (stage layar sudah di-scale 1/dpr).
// Geser jari/mouse atau roda = gulir; ketukan tanpa geseran = onTap(x, y) dengan x, y relatif terhadap ISI (y sudah memperhitungkan gulir).
// Mouse yang melintas = onHover(x, y) (null saat keluar). Batang gulir gaya Minecraft: jalur hitam 6 px GUI di kanan (hanya bila isi lebih
// tinggi dari viewport), gagang abu-abu (#808080 berbingkai #c0c0c0) setinggi viewport^2 / isi (minimal 32 px GUI), bisa diseret atau diketuk.
const DRAG_PX = 6;      // geseran minimal (px perangkat) sebelum dianggap menggulir, bukan mengetuk
const TRACK_GUI = 6, MIN_THUMB_GUI = 32;
const dpr = () => window.devicePixelRatio || 1;

export class ScrollBox {
  constructor(parent, onTap = null, onHover = null) {
    this.onTap = onTap; this.onHover = onHover;
    this.scroll = 0; this.contentH = 0; this.vpW = 0; this.vpH = 0; this.k = 1; this.thumbTop = 0; this.thumbH = 0; this.trackW = 0;
    const vp = this.vp = document.createElement("div");
    vp.style.cssText = "position:absolute;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;";
    const inner = this.inner = document.createElement("div");
    inner.style.cssText = "position:absolute;left:0;top:0;width:100%;will-change:transform;";
    const track = this.track = document.createElement("div");
    track.style.cssText = "position:absolute;right:0;top:0;height:100%;background:#000;pointer-events:none;display:none;";
    const thumb = this.thumb = document.createElement("div");
    thumb.style.cssText = "position:absolute;right:0;top:0;background:#808080;pointer-events:none;display:none;";
    const face = this.face = document.createElement("div");
    face.style.cssText = "position:absolute;left:0;top:0;background:#c0c0c0;";   // right/bottom diisi di place()
    thumb.appendChild(face);
    vp.append(inner, track, thumb);
    parent.appendChild(vp);
    this.drag = null;
    this.local = e => { const r = vp.getBoundingClientRect(); return [(e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr()]; };
    this.onDown = e => {
      if (e.button > 0) return;
      const [x, y] = this.local(e), max = this.max(), id = e.pointerId;
      if (max > 0 && x >= this.vpW - this.trackW) {   // batang gulir: ketuk jalur = loncat, lalu seret gagang
        if (y < this.thumbTop || y > this.thumbTop + this.thumbH) this.setScroll(((y - this.thumbH / 2) / (this.vpH - this.thumbH)) * max);
        this.drag = { id, y0: e.clientY, s0: this.scroll, thumb: true, moved: true };
      } else this.drag = { id, y0: e.clientY, s0: this.scroll, thumb: false, moved: false };
      try { vp.setPointerCapture(id); } catch (err) { /* sentuhan tetap jalan tanpa capture */ }
    };
    this.onMove = e => {
      const d = this.drag;
      if (!d) {
        if (this.onHover && e.pointerType === "mouse") { const [x, y] = this.local(e); this.onHover(x, y + this.scroll); }
        return;
      }
      if (d.id !== e.pointerId) return;
      const dy = (e.clientY - d.y0) * dpr();
      if (d.thumb) { this.setScroll(d.s0 + dy * this.max() / Math.max(1, this.vpH - this.thumbH)); return; }
      if (Math.abs(dy) > DRAG_PX) d.moved = true;
      if (d.moved) this.setScroll(d.s0 - dy);
    };
    this.onUp = e => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (d.moved || !this.onTap) return;
      const [x, y] = this.local(e);
      this.onTap(x, y + this.scroll);
    };
    this.onLeave = () => { if (this.onHover && !this.drag) this.onHover(null, null); };
    this.onCancel = () => { this.drag = null; };
    this.onWheel = e => { e.preventDefault(); this.setScroll(this.scroll + e.deltaY * dpr()); };
    vp.addEventListener("pointerdown", this.onDown);
    vp.addEventListener("pointermove", this.onMove);
    vp.addEventListener("pointerup", this.onUp);
    vp.addEventListener("pointerleave", this.onLeave);
    vp.addEventListener("pointercancel", this.onCancel);
    vp.addEventListener("wheel", this.onWheel, { passive: false });
  }

  max() { return Math.max(0, this.contentH - this.vpH); }

  // x, y, w, h dalam piksel perangkat; k = piksel perangkat per px GUI
  place(x, y, w, h, k) {
    const s = this.vp.style;
    s.left = x + "px"; s.top = y + "px"; s.width = w + "px"; s.height = h + "px";
    this.vpW = w; this.vpH = h; this.k = k; this.trackW = TRACK_GUI * k;
    this.track.style.width = this.trackW + "px";
    this.thumb.style.width = this.trackW + "px";
    this.face.style.right = k + "px"; this.face.style.bottom = k + "px";
    this.setScroll(this.scroll);
  }

  setContent(h) {
    this.contentH = h;
    this.inner.style.height = h + "px";
    this.setScroll(this.scroll);
  }

  setScroll(v) {
    const max = this.max();
    this.scroll = Math.max(0, Math.min(max, v));
    this.inner.style.transform = `translateY(${-this.scroll}px)`;
    if (max <= 0) { this.track.style.display = this.thumb.style.display = "none"; this.thumbH = 0; return; }
    const th = this.thumbH = Math.max(MIN_THUMB_GUI * this.k, Math.min(this.vpH - 8 * this.k, this.vpH * this.vpH / this.contentH));
    this.thumbTop = (this.scroll / max) * (this.vpH - th);
    this.track.style.display = this.thumb.style.display = "block";
    this.thumb.style.height = th + "px";
    this.thumb.style.top = this.thumbTop + "px";
  }

  // Gulir seperlunya agar rentang [top, bottom] (piksel perangkat, koordinat isi) terlihat
  reveal(top, bottom) {
    if (top < this.scroll) this.setScroll(top);
    else if (bottom > this.scroll + this.vpH) this.setScroll(bottom - this.vpH);
  }

  clear() { this.inner.textContent = ""; }

  dispose() {
    const vp = this.vp;
    vp.removeEventListener("pointerdown", this.onDown);
    vp.removeEventListener("pointermove", this.onMove);
    vp.removeEventListener("pointerup", this.onUp);
    vp.removeEventListener("pointerleave", this.onLeave);
    vp.removeEventListener("pointercancel", this.onCancel);
    vp.removeEventListener("wheel", this.onWheel);
    if (vp.parentNode) vp.parentNode.removeChild(vp);
    this.vp = this.inner = this.track = this.thumb = this.face = this.onTap = this.onHover = null;
  }
}
