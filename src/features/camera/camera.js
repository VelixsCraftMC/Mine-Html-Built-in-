import { Mat4 } from "../../core/math/mat4.js";

// Urutan tombol perspektif Minecraft: Dalam -> Belakang -> Depan -> Dalam
export const PerspectiveMode = {
  FIRST_PERSON: 0,
  THIRD_PERSON_BACK: 1,
  THIRD_PERSON_FRONT: 2,
  FREE: 3,                   // Free Cam (features/freecam): kamera lepas dari karakter; di luar siklus tombol perspektif
  FREE_LOOK: 4               // Free Lock (features/freelock): kamera mengorbit karakter, kepala / arah karakter tidak ikut berputar; di luar siklus tombol perspektif
};

export const LOOK_DIST_MIN = 0.5, LOOK_DIST_MAX = 5, LOOK_DIST_DEF = 2;   // jarak orbit Free Lock (blok)

const MODE_COUNT = 3;        // siklus perspektif hanya 3 mode pertama
const BASE_SENSITIVITY = 0.0035; // rad per piksel geser pada skala 1,0
const THIRD_PERSON_DIST = 4.0;  // jarak kamera orang ketiga (blok)
const EYE_HEIGHT = 1.62;        // tinggi mata awal (selanjutnya diatur lewat follow)
const NEAR = 0.05;
const FAR = 1000.0;
const MAX_PITCH = (89.5 * Math.PI) / 180;
const SMOOTH_TAU_MS = 40;       // konstanta waktu penghalus arah pandang (x cameraSmoothing); 0 = langsung
const TILT_SPEED = 1.6;         // rad/detik putaran kemiringan (roll) Free Cam / Free Lock dengan tombol
const FOV_TICK_LERP = 0.5;      // FOV efek menyusul 50% per tick (GameRenderer.tick)

export class Camera {
  constructor(fovDeg = 70) {
    this.fovRad = (fovDeg * Math.PI) / 180;
    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;         // arah yang dituju geseran jari; yaw/pitch menyusul dengan halus
    this.targetPitch = 0;
    this.smoothScale = 1;
    this.fovMul = 1;            // pengali FOV efek (lari/terbang), menyusul fovTarget
    this.fovTarget = 1;
    this.zoomMag = 1;           // perbesaran zoom (1 = tanpa zoom); diatur ctx.zoom (features/zoom), sudah beranimasi
    this.zoomSens = 0;          // 0 = sensitivitas bawaan game (dibagi perbesaran); > 0 = sensitivitas mandiri saat zoom (pengali BASE_SENSITIVITY, tidak dibagi)
    this.sensitivity = BASE_SENSITIVITY;
    this.mode = PerspectiveMode.FIRST_PERSON;

    this.viewMatrix = Mat4.create();
    this.projMatrix = Mat4.create();
    this.viewProjMatrix = Mat4.create();
    this.invViewProj = Mat4.create();
    // Vektor prealokasi agar tidak ada alokasi per frame
    this.backOffset = [0, 0, 0];
    this.eyeOffset = [0, -EYE_HEIGHT, 0];
    this.tmp = Mat4.create();
    this.position = [0, 0, 0]; // posisi kamera di dunia (termasuk orbit orang ketiga)
    this.clip = null;          // opsional: fn(ex, ey, ez, dx, dy, dz, dist) -> jarak aman (kamera tidak menembus blok)
    this.dir = [0, 0, 0];      // arah dari mata ke kamera (orang ketiga)
    this.roll = 0;             // kemiringan kamera (radian); dipakai saat mati (GameRenderer.bobHurt)
    this.rollM = Mat4.create();
    this.baseMode = PerspectiveMode.FIRST_PERSON;   // mode sebelum Free Cam; dipulihkan saat Free Cam selesai
    this.free = { pos: [0, 0, 0], yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };   // pose Free Cam (yaw/pitch/pos kamera, terpisah dari arah pandang karakter)
    this.freeOff = [0, 0, 0];
    this.look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, dist: LOOK_DIST_DEF };   // pose orbit Free Lock (terpisah dari arah pandang karakter)
    this.full360 = false;       // true = pitch Free Cam / Free Lock tidak dibatasi (putaran penuh 360 derajat, boleh terbalik); diatur FreeCam / FreeLock dari Controls
    this.viewTilt = 0;          // kemiringan buatan pemain (Free Cam / Free Lock) yang dipakai matriks view frame ini (rad); label nama ikut miring sebesar ini
    this.tilt = 0;              // kemiringan (roll) Free Cam / Free Lock, radian (sudut rotateZ di ruang kamera); hanya bila full360; dihaluskan menuju tTilt
    this.tTilt = 0;
    this.tiltKeys = [false, false];   // tombol Roll Left / Roll Right sedang ditahan
    this.saved = null;          // kamera sebelum Free Lock: { mode, yaw, pitch, tYaw, tPitch }; dipulihkan persis saat Free Lock selesai
  }

  // FOV dasar (derajat) dari layar Options; pengali efek lari/terbang tetap berlaku di atasnya
  setFov(deg) {
    this.fovRad = (deg * Math.PI) / 180;
  }

  // Perbesaran zoom (>= 1). Optik: FOV mengecil menurut tangen (2x = objek tampak 2x lebih besar), bukan dikali biasa.
  setZoom(mag) {
    this.zoomMag = mag > 1 ? mag : 1;
  }

  // Sensitivitas saat zoom (Controls > Zoom... > Zoom Sensitivity). 0 = bawaan game: Camera Sensitivity dibagi perbesaran (membidik tetap halus).
  // > 0 = mandiri: pengali tetap dari dasar, tidak dibagi perbesaran dan tidak bergantung Camera Sensitivity; bercampur halus saat zoom masuk/keluar.
  setZoomSens(scale) {
    this.zoomSens = scale > 0 ? scale : 0;
  }

  // Radian per piksel geser untuk putaran kamera biasa dan Free Cam (memperhitungkan zoom)
  lookScale() {
    const auto = this.sensitivity / this.zoomMag;
    if (this.zoomSens <= 0 || this.zoomMag <= 1) return auto;
    const w = Math.min(1, Math.log(this.zoomMag) / Math.log(1.25));
    return auto + (BASE_SENSITIVITY * this.zoomSens - auto) * w;
  }

  setRoll(rad) {
    this.roll = rad;
  }

  // Pemasang pemotong jarak kamera orang ketiga (mis. layer blok). null = tanpa pemotongan.
  setClip(fn) {
    this.clip = fn;
  }

  // Kamera mengikuti titik mata pemain (pos = posisi kaki, eye = tinggi mata)
  follow(pos, eye) {
    this.eyeOffset[0] = -pos[0];
    this.eyeOffset[1] = -(pos[1] + eye);
    this.eyeOffset[2] = -pos[2];
  }

  // scale: pengali dari option.json (cameraSensitivity)
  setSensitivityScale(scale) {
    this.sensitivity = BASE_SENSITIVITY * scale;
  }

  // scale: pengali konstanta penghalus (0 = tanpa penghalusan)
  setSmoothing(scale) {
    this.smoothScale = scale;
  }

  // Pengali FOV yang dituju: lari 1,15 dan terbang 1,1 seperti Minecraft
  setFovTarget(mul) {
    this.fovTarget = mul;
  }

  // Kembali ke orang pertama (dipakai saat F5 dinonaktifkan di Controls); saat Free Cam, mode dasarnya yang direset
  resetPerspective() {
    this.baseMode = PerspectiveMode.FIRST_PERSON;
    if (this.saved) this.saved.mode = PerspectiveMode.FIRST_PERSON;   // saat Free Lock: mode tersimpan yang direset
    if (!this.detached()) this.mode = PerspectiveMode.FIRST_PERSON;
  }

  // true bila kamera sedang dikendalikan Free Cam / Free Lock (tombol perspektif tidak berpengaruh)
  detached() {
    return this.mode === PerspectiveMode.FREE || this.mode === PerspectiveMode.FREE_LOOK;
  }

  // Saat Free Cam / Free Lock tombol perspektif tidak berpengaruh
  cyclePerspective() {
    if (!this.detached()) this.mode = (this.mode + 1) % MODE_COUNT;
    return this.mode;
  }

  // Free Cam mulai dari pandangan yang sedang tampil (posisi + arah), jadi tidak ada lompatan saat dinyalakan
  enterFree() {
    if (this.detached()) return;
    const f = this.free, front = this.mode === PerspectiveMode.THIRD_PERSON_FRONT;
    this.baseMode = this.mode;
    f.pos[0] = this.position[0]; f.pos[1] = this.position[1]; f.pos[2] = this.position[2];
    f.yaw = f.tYaw = this.yaw + (front ? Math.PI : 0);
    f.pitch = f.tPitch = front ? -this.pitch : this.pitch;
    this.mode = PerspectiveMode.FREE;
    this.clearTilt();
  }

  exitFree() {
    if (this.mode === PerspectiveMode.FREE) { this.mode = this.baseMode; this.clearTilt(); }
  }

  // Free Lock: kamera mengorbit mata karakter sejauh dist. Menyimpan mode + arah pandang sekarang (dipulihkan exitLook);
  // orbit mulai dari pandangan yang sedang tampil, jadi arahnya tidak melompat. Arah karakter (yaw / pitch) tidak pernah disentuh orbit.
  enterLook(dist = LOOK_DIST_DEF) {
    if (this.detached()) return false;
    const l = this.look, front = this.mode === PerspectiveMode.THIRD_PERSON_FRONT;
    this.saved = { mode: this.mode, yaw: this.yaw, pitch: this.pitch, tYaw: this.targetYaw, tPitch: this.targetPitch };
    l.yaw = l.tYaw = this.yaw + (front ? Math.PI : 0);
    l.pitch = l.tPitch = front ? -this.pitch : this.pitch;
    this.setLookDist(dist);
    this.mode = PerspectiveMode.FREE_LOOK;
    this.clearTilt();
    return true;
  }

  exitLook() {
    if (this.mode !== PerspectiveMode.FREE_LOOK) return false;
    const s = this.saved;
    this.saved = null;
    this.mode = s ? s.mode : PerspectiveMode.FIRST_PERSON;
    this.clearTilt();
    if (s) { this.yaw = s.yaw; this.pitch = s.pitch; this.targetYaw = s.tYaw; this.targetPitch = s.tPitch; }
    return true;
  }

  setLookDist(d) {
    this.look.dist = Math.min(LOOK_DIST_MAX, Math.max(LOOK_DIST_MIN, Number.isFinite(d) ? d : LOOK_DIST_DEF));
  }

  // Kemiringan kamera (roll) Free Cam / Free Lock: hanya saat putaran 360 aktif. rad = tambahan sudut (tetap = 0 bila 360 mati)
  rotateTilt(rad) {
    if (!this.full360 || !this.detached()) return;
    this.tTilt += rad;
    if (this.smoothScale <= 0) this.tilt = this.tTilt;
  }

  setTiltKey(i, on) { this.tiltKeys[i] = !!on; }

  // Kembali tegak dengan halus (tombol Reset Roll)
  resetTilt() { this.tTilt = 0; }

  clearTilt() { this.tilt = this.tTilt = 0; this.tiltKeys[0] = this.tiltKeys[1] = false; }

  // Dipanggil FreeCam / FreeLock tiap frame: tombol roll menggerakkan target, 360 mati = kembali tegak; tilt menyusul target dengan penghalus yang sama
  smoothTilt(dtMs) {
    if (!this.full360) this.tTilt = 0;
    else this.tTilt += ((this.tiltKeys[1] ? 1 : 0) - (this.tiltKeys[0] ? 1 : 0)) * TILT_SPEED * dtMs / 1000;
    const TAU = Math.PI * 2;
    if (Math.abs(this.tTilt) > Math.PI) { const w = TAU * Math.sign(this.tTilt); this.tTilt -= w; this.tilt -= w; }   // satu putaran penuh: tidak berputar balik
    const a = this.smoothScale <= 0 ? 1 : 1 - Math.exp(-dtMs / (SMOOTH_TAU_MS * this.smoothScale));
    this.tilt += (this.tTilt - this.tilt) * a;
    if (Math.abs(this.tilt) < 1e-5 && this.tTilt === 0) this.tilt = 0;
  }

  // Pitch dijepit +-89,5 derajat, kecuali putaran 360 (full360) aktif
  limitPitch(p) {
    return this.full360 ? p : Math.max(-MAX_PITCH, Math.min(MAX_PITCH, p));
  }

  // Geseran jari memutar orbit Free Lock; sensitivitas sama dengan kamera biasa (lookScale: Camera Sensitivity + zoom)
  rotateLook(deltaX, deltaY) {
    const l = this.look, k = this.lookScale();
    l.tYaw += deltaX * k;
    l.tPitch = this.limitPitch(l.tPitch + deltaY * k);
    if (this.smoothScale <= 0) { l.yaw = l.tYaw; l.pitch = l.tPitch; }
  }

  // Orbit menyusul targetnya dengan penghalus yang sama dengan kamera biasa
  smoothLook(dtMs) {
    const l = this.look;
    if (!this.full360) { l.tPitch = this.limitPitch(l.tPitch); l.pitch = this.limitPitch(l.pitch); }   // 360 dimatikan saat terbalik: kembali ke batas
    const a = this.smoothScale <= 0 ? 1 : 1 - Math.exp(-dtMs / (SMOOTH_TAU_MS * this.smoothScale));
    l.yaw += (l.tYaw - l.yaw) * a;
    l.pitch += (l.tPitch - l.pitch) * a;
  }

  // Geseran jari menggeser arah Free Cam (sama seperti rotate(), tetapi untuk kamera bebas)
  rotateFree(deltaX, deltaY) {
    const f = this.free;
    const k = this.lookScale();
    f.tYaw += deltaX * k;
    f.tPitch = this.limitPitch(f.tPitch + deltaY * k);
    if (this.smoothScale <= 0) { f.yaw = f.tYaw; f.pitch = f.tPitch; }
  }

  // Arah Free Cam menyusul targetnya dengan penghalus yang sama dengan kamera biasa (ikut Cinematic)
  smoothFree(dtMs) {
    const f = this.free;
    if (!this.full360) { f.tPitch = this.limitPitch(f.tPitch); f.pitch = this.limitPitch(f.pitch); }
    const a = this.smoothScale <= 0 ? 1 : 1 - Math.exp(-dtMs / (SMOOTH_TAU_MS * this.smoothScale));
    f.yaw += (f.tYaw - f.yaw) * a;
    f.pitch += (f.tPitch - f.pitch) * a;
  }

  // Geseran jari hanya menggeser target; smooth() yang menggerakkan kamera agar tidak patah-patah
  rotate(deltaX, deltaY) {
    const k = this.lookScale();
    this.targetYaw += deltaX * k;
    this.targetPitch += deltaY * k; // jari turun = melihat ke bawah (pitch positif = bawah), searah geser horizontal
    if (this.targetPitch > MAX_PITCH) this.targetPitch = MAX_PITCH;
    if (this.targetPitch < -MAX_PITCH) this.targetPitch = -MAX_PITCH;
    if (this.smoothScale <= 0) { this.yaw = this.targetYaw; this.pitch = this.targetPitch; }
  }

  // Kamera menyusul target secara eksponensial (bebas FPS): gerakan jari yang datang per kelompok event
  // menjadi putaran yang mengalir, mirip kamera Minecraft di layar sentuh. Dipanggil sekali per frame.
  smooth(dtMs) {
    const dy = this.targetYaw - this.yaw, dp = this.targetPitch - this.pitch;
    if (this.smoothScale <= 0 || (Math.abs(dy) < 1e-5 && Math.abs(dp) < 1e-5)) {
      this.yaw = this.targetYaw; this.pitch = this.targetPitch;
      return;
    }
    const a = 1 - Math.exp(-dtMs / (SMOOTH_TAU_MS * this.smoothScale));
    this.yaw += dy * a;
    this.pitch += dp * a;
  }

  // FOV efek menyusul fovTarget 50% per tick
  stepFov(dtMs) {
    this.fovMul += (this.fovTarget - this.fovMul) * (1 - Math.pow(1 - FOV_TICK_LERP, dtMs / 50));
  }

  // bob (opsional): matriks view bobbing, hanya dipakai di orang pertama
  update(aspect, bob = null) {
    let fov = this.fovRad * this.fovMul;
    if (this.zoomMag > 1.0001) fov = 2 * Math.atan(Math.tan(fov / 2) / this.zoomMag);
    Mat4.perspective(this.projMatrix, fov, aspect, NEAR, FAR);

    let yaw = this.yaw;
    let pitch = this.pitch;
    let dist = 0.0;
    const free = this.mode === PerspectiveMode.FREE;

    if (free) {
      yaw = this.free.yaw;
      pitch = this.free.pitch;
    } else if (this.mode === PerspectiveMode.FREE_LOOK) {   // orbit Free Lock: arah + jarak sendiri, kamera tetap mengitari mata karakter
      yaw = this.look.yaw;
      pitch = this.look.pitch;
      dist = this.look.dist;
    } else if (this.mode === PerspectiveMode.THIRD_PERSON_FRONT) {
      // Seperti Minecraft: yaw +180 dan pitch dibalik, kamera menghadap wajah
      yaw += Math.PI;
      pitch = -pitch;
      dist = THIRD_PERSON_DIST;
    } else if (this.mode === PerspectiveMode.THIRD_PERSON_BACK) {
      dist = THIRD_PERSON_DIST;
    }

    const m = this.viewMatrix;
    for (let i = 0; i < 16; i++) m[i] = (i % 5 === 0) ? 1 : 0;

    // Kamera mengorbit titik mata sejauh dist (termasuk pitch). Bila ada blok di jalur, jarak dipendekkan
    // sampai sebelum blok pertama (seperti Minecraft) sehingga kamera depan/belakang tidak menembus blok.
    if (dist > 0 && this.clip) {
      const cp = Math.cos(pitch), d = this.dir;
      d[0] = -Math.sin(yaw) * cp;   // kamera berada di belakang arah pandang efektif
      d[1] = Math.sin(pitch);
      d[2] = Math.cos(yaw) * cp;
      dist = this.clip(-this.eyeOffset[0], -this.eyeOffset[1], -this.eyeOffset[2], d[0], d[1], d[2], dist);
    }
    if (dist > 0) {
      this.backOffset[2] = -dist;
      Mat4.translate(m, m, this.backOffset);
    }
    Mat4.rotateX(m, m, pitch);
    Mat4.rotateY(m, m, yaw);
    if (free) {   // Free Cam: kamera di posisi bebas; tanpa orbit, view bobbing, atau miring
      const o = this.freeOff, fp = this.free.pos;
      o[0] = -fp[0]; o[1] = -fp[1]; o[2] = -fp[2];
      Mat4.translate(m, m, o);
    } else Mat4.translate(m, m, this.eyeOffset);
    if (bob && this.mode === PerspectiveMode.FIRST_PERSON) {
      Mat4.multiply(this.tmp, bob, m);
      Mat4.copy(m, this.tmp);
    }
    const rz = (free ? 0 : this.roll) + (this.detached() ? this.tilt : 0);   // Free Cam: tanpa roll mati / terluka, hanya kemiringan buatan pemain
    this.viewTilt = this.detached() ? this.tilt : 0;
    if (rz !== 0) { // miring di ruang kamera, setelah view bobbing
      const r = this.rollM;
      for (let i = 0; i < 16; i++) r[i] = (i % 5 === 0) ? 1 : 0;
      Mat4.rotateZ(r, r, rz);
      Mat4.multiply(this.tmp, r, m);
      Mat4.copy(m, this.tmp);
    }

    // View = [R | t] kaku -> posisi dunia = -R^T * t
    const c = this.position;
    c[0] = -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]);
    c[1] = -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]);
    c[2] = -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]);

    Mat4.multiply(this.viewProjMatrix, this.projMatrix, this.viewMatrix);
    Mat4.invert(this.invViewProj, this.viewProjMatrix);
  }

  getInvViewProj() {
    return this.invViewProj;
  }
}
