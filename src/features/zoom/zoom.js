import { ZoomConfig as C } from "./config.js";
import { ZoomPinch } from "./zoom-pinch.js";
import { ZoomAnims } from "./zoom-anims.js";

const BLOCKING = ["chat", "sleep", "death", "inventory", "container"];   // layar yang menutupi dunia: zoom otomatis keluar

// Zoom kamera (ctx.zoom). Dua sumber niat zoom yang bekerja bersama:
//   held     komputer: tahan C (aksi "zoom" di keybinds); roda mouse sambil menahan C mengubah skala (wheel)
//   toggled  Android: ketuk tombol C = masuk mode zoom, ketuk lagi = keluar; di mode zoom cubit layar mengubah skala (ZoomPinch)
// Masuk / keluar zoom memutar ANIMASI dari aset (assets/zoom/zoom_in.json / zoom_out.json, pilihan di Controls > Zoom...):
// perbesaran bergerak di ruang log dari nilai sekarang ke tujuan menurut durasi + kurva bezier aset. Perubahan skala di tengah zoom
// (roda / cubit) dan penyesuaian setelah animasi selesai memakai penghalus eksponensial pendek. level = skala yang dipilih pemain.
// Pengaturan dibaca dari ctx.options.controls (zoomMax, zoomSens, zoomSensValue, zoomPinch, zoomInAnim, zoomOutAnim); tanpa options = bawaan.
export class Zoom {
  constructor(ctx) {
    this.ctx = ctx;
    this.level = C.defaultMag;
    this.held = false;
    this.toggled = false;
    this.mag = 1;               // perbesaran saat ini (animasi)
    this.on = false;            // niat zoom pada frame sebelumnya (mendeteksi masuk / keluar)
    this.anim = null;           // animasi masuk/keluar yang sedang berjalan: { a, from, t }
    this.pinch = ctx.glContext && ctx.glContext.canvas ? new ZoomPinch(ctx.glContext.canvas, this, ctx.look, ctx.touch) : null;
  }

  opt() { return (this.ctx && this.ctx.options && this.ctx.options.controls) || {}; }

  // Batas atas skala pilihan pemain (Max Zoom), dalam C.minMag..C.maxMag
  max() {
    const m = this.opt().zoomMax;
    return Math.max(C.minMag, Math.min(C.maxMag, typeof m === "number" ? m : C.maxMag));
  }

  pinchOn() { return this.opt().zoomPinch !== false; }

  // Pemain sedang meminta zoom (belum tentu animasinya selesai)
  get active() { return this.held || this.toggled; }

  setHeld(v) { this.held = !!v; }

  toggle() { this.toggled = !this.toggled; }

  // Kembali ke skala bawaan (dipakai saat Pinch Zoom dimatikan: skala hasil cubit tidak tersisa)
  resetLevel() { this.setLevel(C.defaultMag); }

  setLevel(m) { this.level = Math.max(C.minMag, Math.min(this.max(), m)); }

  // Roda mouse: ke atas (deltaY < 0) = zoom in. mode 1 = satuan baris (Firefox)
  wheel(deltaY, mode = 0) {
    const d = Math.max(-3, Math.min(3, (mode === 1 ? deltaY * 33 : deltaY) / 100));
    this.setLevel(this.level * Math.pow(C.wheelStep, -d));
  }

  // Mulai animasi masuk (in) atau keluar (out) dari perbesaran sekarang
  begin(into) {
    const o = this.opt(), dir = into ? "in" : "out";
    this.anim = { a: ZoomAnims.get(dir, into ? o.zoomInAnim : o.zoomOutAnim), from: Math.log(this.mag), t: 0 };
  }

  // Dipanggil sekali per frame oleh app (juga saat jeda, supaya zoom out tetap beranimasi)
  update(dtMs) {
    const s = this.ctx.screens, o = this.opt();
    const blocked = !!s && (s.pausesGame || BLOCKING.some(id => s.has(id)));
    if (blocked) this.toggled = false;                  // buka menu/chat/inventory: mode zoom Android berakhir
    const want = !blocked && this.active;
    if (this.level > this.max()) this.level = this.max();   // Max Zoom diturunkan
    if (want !== this.on) { this.on = want; this.begin(want); }
    const goal = Math.log(want ? this.level : 1);
    let ln = Math.log(this.mag);
    const an = this.anim;
    if (an) {
      an.t += dtMs;
      const d = an.a.durationMs, p = d > 0 ? Math.min(1, an.t / d) : 1;
      if (p >= 1) { ln = goal; this.anim = null; }
      else ln = an.from + (goal - an.from) * an.a.fn(p);   // kurva boleh melampaui 1 (Bounce)
    } else if (Math.abs(goal - ln) < C.snap) ln = goal;
    else ln += (goal - ln) * (1 - Math.exp(-dtMs / C.smoothMs));
    this.mag = Math.max(1, Math.exp(ln));
    const cam = this.ctx.camera;
    cam.setZoom(this.mag);
    cam.setZoomSens(o.zoomSens === "custom" && typeof o.zoomSensValue === "number" ? o.zoomSensValue : 0);   // 0 = bawaan game (otomatis menurun)
  }

  dispose() {
    if (this.pinch) this.pinch.dispose();
    this.pinch = this.ctx = null;
  }
}
