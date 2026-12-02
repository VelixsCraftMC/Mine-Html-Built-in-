// Cubit layar (dua jari di canvas) mengubah skala zoom, hanya selagi mode zoom aktif. Rasio jarak jari = rasio skala:
// jari merenggang = zoom in. Selama dicubit, geser kamera dan tahan-hancurkan dibekukan (look.suspended, touch.cancel)
// supaya jari pertama tidak ikut memutar kamera atau menghancurkan blok. Hanya jari yang mulai di canvas yang dihitung
// (jari di d-pad/tombol tidak ikut), jadi menggerakkan karakter sambil cubit tidak mungkin tertukar.
export class ZoomPinch {
  constructor(canvas, zoom, look, touch) {
    this.canvas = canvas; this.zoom = zoom; this.look = look; this.touch = touch;
    this.pts = new Map();   // id jari -> {x, y}
    this.on = false;
    this.base = 0;          // jarak dua jari saat cubit dimulai
    this.start = 1;         // skala saat cubit dimulai
    this.onStart = e => this.handleStart(e);
    this.onMove = e => this.handleMove(e);
    this.onEnd = e => this.handleEnd(e);
    const opt = { passive: true };
    canvas.addEventListener("touchstart", this.onStart, opt);
    canvas.addEventListener("touchmove", this.onMove, opt);
    canvas.addEventListener("touchend", this.onEnd, opt);
    canvas.addEventListener("touchcancel", this.onEnd, opt);
  }

  get pinching() { return this.on; }

  gap() {
    const it = this.pts.values(), a = it.next().value, b = it.next().value;
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  // Mulai cubit bila sudah dua jari dan mode zoom aktif (skala awal = skala sekarang)
  check() {
    if (this.on || this.pts.size < 2 || !this.zoom.active || !this.zoom.pinchOn()) return;   // Pinch Zoom OFF (Controls > Zoom...): dua jari biasa
    this.base = this.gap();
    if (this.base < 1) return;
    this.on = true;
    this.start = this.zoom.level;
    this.look.suspended = true;
    this.touch.cancel();
  }

  handleStart(e) {
    for (const t of e.changedTouches) this.pts.set(t.identifier, { x: t.clientX, y: t.clientY });
    this.check();
  }

  handleMove(e) {
    for (const t of e.changedTouches) { const p = this.pts.get(t.identifier); if (p) { p.x = t.clientX; p.y = t.clientY; } }
    if (!this.on) return;
    if (!this.zoom.active || !this.zoom.pinchOn()) { this.stop(); return; }   // mode zoom berakhir / Pinch Zoom dimatikan saat masih dicubit
    this.zoom.setLevel(this.start * this.gap() / this.base);
  }

  handleEnd(e) {
    for (const t of e.changedTouches) this.pts.delete(t.identifier);
    if (this.on) { this.stop(); this.check(); }   // masih ada >= 2 jari (pasangan berganti): mulai lagi dari skala sekarang
  }

  stop() {
    this.on = false;
    this.look.suspended = false;
  }

  dispose() {
    const c = this.canvas;
    if (c) {
      c.removeEventListener("touchstart", this.onStart);
      c.removeEventListener("touchmove", this.onMove);
      c.removeEventListener("touchend", this.onEnd);
      c.removeEventListener("touchcancel", this.onEnd);
    }
    this.stop();
    this.canvas = this.zoom = this.look = this.touch = null;
  }
}
