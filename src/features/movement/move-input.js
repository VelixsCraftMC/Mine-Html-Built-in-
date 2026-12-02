import { MoveConfig } from "./config.js";

// Status input gerak: diisi HUD sentuh / keyboard, dibaca fisika. Aksi tombol = satu method.
export class MoveInput {
  constructor() {
    this.forward = this.back = this.left = this.right = false;
    this.stick = false;      // true = arah dari joystick analog (sx, sz: -1..1; sz + = maju, sx + = kanan)
    this.sx = this.sz = 0;
    this.jump = false;
    this.down = false;       // tombol turun saat terbang (tahan)
    this.sneak = false;      // toggle
    this.sprint = false;     // toggle; berhenti saat maju dilepas atau jongkok
    this.flyToggle = false;  // pulsa satu kali
    this.taps = { jump: -1e9, down: -1e9 };
  }

  setDirs(f, b, l, r) { this.stick = false; this.forward = f; this.back = b; this.left = l; this.right = r; }
  // Joystick analog: besar dorongan ikut jarak (fisika memakai sx/sz); flag arah tetap diisi untuk lari dan Free Cam
  setStick(x, z) {
    const k = 0.3827;
    this.stick = x !== 0 || z !== 0; this.sx = x; this.sz = z;
    this.forward = z > k; this.back = z < -k; this.left = x < -k; this.right = x > k;
  }
  toggleSneak() { this.sneak = !this.sneak; }
  toggleSprint() { this.sprint = !this.sprint; }
  requestFly() { this.flyToggle = true; }

  // Dua kali tap tombol yang sama dalam doubleTapMs = terbang / berhenti terbang
  tap(k, now) {
    const dbl = now - this.taps[k] < MoveConfig.doubleTapMs;
    this.taps[k] = dbl ? -1e9 : now;
    if (dbl) this.flyToggle = true;
  }

  pressJump(now = performance.now()) { this.tap("jump", now); this.jump = true; }
  releaseJump() { this.jump = false; }
  pressDown(now = performance.now()) { this.tap("down", now); this.down = true; }
  releaseDown() { this.down = false; }

  consumeFlyToggle() {
    const v = this.flyToggle;
    this.flyToggle = false;
    return v;
  }
}
