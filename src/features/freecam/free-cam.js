import { WorldConfig as W } from "../blocks/config.js";
import { lookDir } from "../blocks/raycast.js";
import { FreeCamConfig as C } from "./config.js";
import { slide } from "./collide.js";

// Free Cam: kamera lepas dari karakter dan bergerak bebas (geser layar = putar, d-pad / WASD = gerak, lompat = naik, jongkok / turun = turun).
//   Tombol Cam di samping tombol jeda (atau F9):
//     ketuk       bergilir: Free Cam -> Lock Position -> Normal. Saat Free Cam, karakter diam (input gerak, serang, dan pasang blok tidak sampai ke karakter).
//     tahan lama  KUNCI posisi kamera: kamera tetap di tempatnya dan kontrol kembali ke karakter (karakter bisa berjalan).
//                 Tahan lama lagi = lepas kunci, kamera bebas lagi. Saat mati, tahan lama = langsung terkunci di posisi pandang sekarang.
//     Controls > Free Cam Lock: Follow = kamera terkunci terus membidik karakter; Fixed = arah pandang dibiarkan seperti saat dikunci.
//   Controls > Free Cam Noclip: ON = kamera menembus blok; OFF = blok menahan kamera. Controls > Free Cam Speed = kecepatan.
//   Menjauh >= 12 chunk (horizontal) dari karakter: kamera meluncur kembali ke mata karakter lalu Free Cam mati sendiri.
//   Chunk digenerasi / digambar juga di sekitar kamera (ChunkManager.update(player, focus())). Mati / dinonaktifkan di Controls = Free Cam mati.
// Arah pandang karakter (camera.yaw/pitch) tidak disentuh; pose kamera ada di camera.free (mode PerspectiveMode.FREE).
const TAU = Math.PI * 2;
const wrap = a => a - TAU * Math.round(a / TAU);   // selisih sudut terpendek (-pi..pi)
const F = [0, 0, 0];
const MAX_P = 1.5;

export class FreeCam {
  constructor(ctx, now = () => performance.now()) {
    this.ctx = ctx;
    this.now = now;
    this.on = false;
    this.locked = false;      // posisi dikunci: kontrol kembali ke karakter
    this.returning = false;   // meluncur kembali (terlalu jauh)
    this.vel = [0, 0, 0];
    this.down = false;        // tombol Cam sedang ditahan
    this.t0 = 0;
    this.fired = false;       // tahan lama sudah dijalankan (jangan ditambah ketukan saat dilepas)
  }

  opt() { return (this.ctx && this.ctx.options && this.ctx.options.controls) || {}; }
  enabled() { return this.opt().freeCamKey !== false; }
  noclip() { return this.opt().freeCamNoclip !== false; }
  follow() { return this.opt().freeCamLock !== "fixed"; }
  full360() { return this.opt().free360 === true; }
  speed() { const s = this.opt().freeCamSpeed; return s > 0 ? s : 1; }

  // Input (geseran, d-pad, serang) diarahkan ke kamera, bukan karakter
  driving() { return this.on && !this.locked && !this.returning; }

  // Titik tengah chunk kedua untuk ChunkManager (posisi kamera), atau null
  focus() { return this.on ? this.ctx.camera.free.pos : null; }

  // --- tombol Cam: ketuk / tahan lama ---
  press() {
    if (!this.enabled() || this.down) return;
    this.down = true; this.t0 = this.now(); this.fired = false;
  }

  release() {
    if (!this.down) return;
    this.down = false;
    if (this.fired) return;
    if (this.now() - this.t0 >= C.longPressMs) this.longPress(); else this.tap();
  }

  // Ketuk bergilir: Normal -> Free Cam -> Lock Position -> Normal
  tap() {
    if (!this.on) return this.start(false);
    if (!this.locked) { this.setLocked(true); return true; }
    return this.stop();
  }

  longPress() {
    this.fired = true;
    if (this.on) this.setLocked(!this.locked); else this.start(true);
  }

  // Tombol Free Lock di HUD: kunci / lepas kunci posisi kamera (sama dengan tahan lama tombol Cam), hanya saat Free Cam nyala
  toggleLock() { if (this.on) this.setLocked(!this.locked); }

  // --- status ---
  start(locked = false) {
    const c = this.ctx;
    if (this.on || !this.enabled() || c.player.dead) return false;
    if (c.freelock && c.freelock.on) c.freelock.stop();   // Free Lock dimatikan dulu (kamera kembali ke mode sebelumnya)
    c.camera.enterFree();
    this.on = true; this.locked = !!locked; this.returning = false;
    this.reset();
    return true;
  }

  stop() {
    if (!this.on) return false;
    this.on = this.locked = this.returning = false;
    this.reset();
    this.ctx.camera.exitFree();
    return true;
  }

  setLocked(v) {
    if (!this.on) return;
    this.locked = !!v; this.returning = false;
    this.reset();
  }

  // Menghapus sisa input gerak (jongkok / lari toggle, kecepatan) tiap peralihan kontrol kamera <-> karakter
  reset() {
    const m = this.ctx.move;
    this.vel[0] = this.vel[1] = this.vel[2] = 0;
    m.sneak = false; m.sprint = false; m.flyToggle = false;
  }

  rotate(dx, dy) { this.ctx.camera.rotateFree(dx, dy); }

  // Dipanggil tiap frame dari layer pemain (dunia tidak dijeda)
  update(dtMs) {
    if (this.down && !this.fired && this.now() - this.t0 >= C.longPressMs) this.longPress();   // terkunci begitu cukup lama ditahan
    if (!this.on) return;
    const c = this.ctx, p = c.player, f = c.camera.free;
    if (!this.enabled() || p.dead) { this.stop(); return; }
    c.camera.full360 = this.full360();   // Controls > 360 Rotation
    c.camera.smoothTilt(dtMs);           // kemiringan (roll): dua jari memutar / tombol Roll; 360 mati = tegak
    if (!this.returning && this.tooFar(p, f)) this.beginReturn();
    if (this.returning) { this.glide(dtMs, p, f); return; }
    if (this.locked) this.track(p, f);
    else this.fly(dtMs, f);
    f.pos[1] = Math.max(C.minY, Math.min(C.maxY, f.pos[1]));
    c.camera.smoothFree(dtMs);
  }

  tooFar(p, f) {
    const lim = C.returnChunks * W.chunk;
    return Math.max(Math.abs(f.pos[0] - p.pos[0]), Math.abs(f.pos[2] - p.pos[2])) >= lim;
  }

  beginReturn() {
    this.returning = true;
    this.reset();
    this.ctx.chat.system("Free Cam: too far from the character, returning", "gray");
  }

  // Meluncur ke mata karakter dengan arah pandang karakter; sampai = Free Cam mati (true)
  glide(dtMs, p, f) {
    const cam = this.ctx.camera, k = 1 - Math.exp(-dtMs / C.returnTauMs);
    const tx = p.pos[0], ty = p.pos[1] + p.eye, tz = p.pos[2];
    f.pos[0] += (tx - f.pos[0]) * k; f.pos[1] += (ty - f.pos[1]) * k; f.pos[2] += (tz - f.pos[2]) * k;
    f.tYaw = f.yaw + wrap(cam.yaw - f.yaw);
    f.tPitch = cam.pitch;
    cam.resetTilt();   // kembali tegak selagi meluncur pulang
    cam.smoothFree(dtMs);
    if (Math.hypot(tx - f.pos[0], ty - f.pos[1], tz - f.pos[2]) < C.returnDone) { this.stop(); return true; }
    return false;
  }

  // Kamera terkunci mode Follow: tetap di tempat, terus membidik karakter (sudut dihaluskan smoothFree)
  track(p, f) {
    if (!this.follow()) return;
    const dx = p.pos[0] - f.pos[0], dy = p.pos[1] + p.eye * C.trackHeight - f.pos[1], dz = p.pos[2] - f.pos[2], h = Math.hypot(dx, dz);
    if (Math.hypot(h, dy) < C.trackMinDist) return;
    f.tYaw = f.yaw + wrap(Math.atan2(dx, -dz) - f.yaw);
    f.tPitch = Math.max(-MAX_P, Math.min(MAX_P, Math.atan2(-dy, h)));
  }

  // Gerak bebas: maju/mundur sepanjang arah pandang (termasuk naik/turun), geser kiri/kanan mendatar, lompat = naik, jongkok / turun = turun
  fly(dtMs, f) {
    const m = this.ctx.move, v = this.vel, s = dtMs / 1000;
    m.consumeFlyToggle();   // ketuk-2x lompat tidak boleh "tersimpan" untuk karakter
    const fw = (m.forward ? 1 : 0) - (m.back ? 1 : 0), st = (m.right ? 1 : 0) - (m.left ? 1 : 0), up = (m.jump ? 1 : 0) - (m.sneak || m.down ? 1 : 0);
    lookDir(F, f.yaw, f.pitch);
    const flip = Math.cos(f.pitch) < 0 ? -1 : 1;   // terbalik (360): kiri / kanan layar berbalik
    let tx = F[0] * fw + Math.cos(f.yaw) * st * flip, ty = F[1] * fw + up, tz = F[2] * fw + Math.sin(f.yaw) * st * flip;
    const len = Math.hypot(tx, ty, tz), sp = C.speed * this.speed() * (m.sprint ? C.sprintMul : 1), k = len > 1 ? sp / len : sp;
    tx *= k; ty *= k; tz *= k;
    const a = 1 - Math.exp(-dtMs / C.accTauMs);
    v[0] += (tx - v[0]) * a; v[1] += (ty - v[1]) * a; v[2] += (tz - v[2]) * a;
    if (this.noclip()) { f.pos[0] += v[0] * s; f.pos[1] += v[1] * s; f.pos[2] += v[2] * s; return; }
    const blocks = this.ctx.world && this.ctx.world.get("blocks");
    slide(blocks && blocks.grid, f.pos, v, s);
  }

  dispose() {
    this.stop();
    this.ctx = null;
  }
}
