import { FreeLockConfig as C } from "./config.js";

// Free Lock (free looking view): kamera mengorbit karakter. Beda dengan Free Cam: kamera tidak lepas dari karakter, tetapi selalu mengitari mata karakter pada jarak tetap.
//   Tombol Free Lock di samping F5 (atau F4): nyala / mati.
//   Geser layar memutar kamera mengelilingi karakter (sensitivitas sama dengan kamera biasa). Arah kepala / badan karakter (camera.yaw / pitch) TIDAK berubah,
//   jadi d-pad / WASD, serang, dan pasang blok tetap bekerja ke arah yang dihadap karakter sebelum Free Lock.
//   Saat nyala, kamera dan arah pandang sebelumnya disimpan (Camera.enterLook); saat mati dipulihkan persis (Camera.exitLook).
//   Controls > 360 Rotation (Free Cam + Free Lock): pitch tanpa batas, kamera boleh berputar penuh sampai terbalik.
//   Controls > Free Lock... : Camera Distance (0,5 - 5 blok, bawaan 2) dan Free Lock ON / OFF. OFF = tombol hilang, F4 ditelan, mode dimatikan.
//   Free Cam dan Free Lock saling meniadakan: menyalakan salah satu mematikan yang lain. Mati = Free Lock mati.
export class FreeLock {
  constructor(ctx) {
    this.ctx = ctx;
    this.on = false;
  }

  opt() { return (this.ctx && this.ctx.options && this.ctx.options.controls) || {}; }
  enabled() { return this.opt().freeLockKey !== false; }

  // Jarak orbit dari Controls (blok), selalu dalam batas
  distance() {
    const d = this.opt().freeLockDistance;
    return typeof d === "number" && Number.isFinite(d) ? Math.min(C.maxDist, Math.max(C.minDist, d)) : C.defDist;
  }

  toggle() { return this.on ? this.stop() : this.start(); }

  start() {
    const c = this.ctx;
    if (this.on || !this.enabled() || c.player.dead) return false;
    if (c.freecam && c.freecam.on) c.freecam.stop();   // Free Cam dimatikan dulu: kamera kembali ke mode asalnya, lalu disimpan di bawah
    c.camera.full360 = this.opt().free360 === true;
    if (!c.camera.enterLook(this.distance())) return false;
    this.on = true;
    return true;
  }

  stop() {
    if (!this.on) return false;
    this.on = false;
    this.ctx.camera.exitLook();
    return true;
  }

  // Jarak baru dari Controls berlaku langsung
  refresh() { if (this.on) this.ctx.camera.setLookDist(this.distance()); }

  rotate(dx, dy) { this.ctx.camera.rotateLook(dx, dy); }

  // Dipanggil tiap frame dari layer pemain (dunia tidak dijeda)
  update(dtMs) {
    if (!this.on) return;
    if (!this.enabled() || this.ctx.player.dead) { this.stop(); return; }
    this.refresh();
    this.ctx.camera.full360 = this.opt().free360 === true;   // Controls > 360 Rotation
    this.ctx.camera.smoothTilt(dtMs);   // kemiringan (roll): dua jari memutar / tombol Roll; 360 mati = tegak
    this.ctx.camera.smoothLook(dtMs);
  }

  dispose() {
    this.stop();
    this.ctx = null;
  }
}
