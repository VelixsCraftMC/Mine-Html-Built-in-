// Putar dua jari di layar = kemiringan kamera (roll), hanya saat Free Cam bebas atau Free Lock nyala dan Controls > 360 Rotation ON.
// Selama diputar, geser kamera dan tahan-hancurkan dibekukan (look.suspended, touch.cancel) supaya jari pertama tidak ikut memutar kamera.
// Hanya jari yang mulai di canvas yang dihitung (jari di d-pad / tombol tidak ikut). Zoom (cubit) punya prioritas: saat mode zoom aktif, twist tidak jalan.
const TAU = Math.PI * 2;
const wrap = a => a - TAU * Math.round(a / TAU);

export class RollTwist {
  constructor(canvas, ctx) {
    this.canvas = canvas; this.ctx = ctx;
    this.pts = new Map();   // id jari -> {x, y}
    this.on = false;
    this.prev = 0;          // sudut garis dua jari pada langkah sebelumnya
    this.onStart = e => this.handleStart(e);
    this.onMove = e => this.handleMove(e);
    this.onEnd = e => this.handleEnd(e);
    const opt = { passive: true };
    canvas.addEventListener("touchstart", this.onStart, opt);
    canvas.addEventListener("touchmove", this.onMove, opt);
    canvas.addEventListener("touchend", this.onEnd, opt);
    canvas.addEventListener("touchcancel", this.onEnd, opt);
  }

  enabled() {
    const c = this.ctx, fc = c.freecam, fl = c.freelock, o = c.options && c.options.controls;
    return !!o && o.free360 === true && ((!!fc && fc.driving()) || (!!fl && fl.on)) && !(c.zoom && c.zoom.active);
  }

  angle() {
    const it = this.pts.values(), a = it.next().value, b = it.next().value;
    return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
  }

  check() {
    if (this.on || this.pts.size < 2 || !this.enabled()) return;
    this.prev = this.angle();
    this.on = true;
    this.ctx.look.suspended = true;
    this.ctx.touch.cancel();
  }

  handleStart(e) {
    for (const t of e.changedTouches) this.pts.set(t.identifier, { x: t.clientX, y: t.clientY });
    this.check();
  }

  handleMove(e) {
    for (const t of e.changedTouches) { const p = this.pts.get(t.identifier); if (p) { p.x = t.clientX; p.y = t.clientY; } }
    if (!this.on) return;
    if (!this.enabled()) { this.stop(); return; }
    const a = this.angle();
    this.ctx.camera.rotateTilt(-wrap(a - this.prev));   // jari berputar searah jarum jam = pemandangan ikut berputar searah jarum jam
    this.prev = a;
  }

  handleEnd(e) {
    for (const t of e.changedTouches) this.pts.delete(t.identifier);
    if (this.on) { this.stop(); this.check(); }   // masih ada >= 2 jari (pasangan berganti): mulai lagi
  }

  stop() {
    this.on = false;
    if (this.ctx) this.ctx.look.suspended = false;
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
    this.canvas = this.ctx = null;
  }
}
