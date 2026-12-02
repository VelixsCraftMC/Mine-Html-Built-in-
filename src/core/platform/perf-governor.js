// Penjaga FPS: bila GPU tidak mengejar refresh rate layar (frame terus melambat), resolusi render diturunkan bertahap
// (canvas lebih kecil, UI DOM tetap tajam) lalu dinaikkan lagi bila sudah lega. Tujuannya mencegah FPS anjlok mendadak di
// HP kelas menengah. Pengaman: bila penurunan tidak memperbaiki frame time (penyebabnya CPU, bukan GPU), langkah dibatalkan
// dan penjaga diam (30 dtk, lalu makin lama), jadi kualitas tidak turun percuma. Tanpa alokasi per frame.
const STEPS = [1, 0.85, 0.7, 0.6, 0.5];
// Konstanta yang sama dibaca layar Performance Info, jadi teks penjelasannya selalu cocok dengan perilaku sebenarnya.
const RING = 240;          // frame yang diingat (perkiraan refresh rate = persentil ke-20)
const WINDOW = 30;         // evaluasi tiap sekian frame
const SLOW = 1.15;         // frame time rata-rata > 115% target (di bawah ~52 fps pada sasaran 60) = terlalu lambat
const FAST = 1.12;         // < 112% target = lega
const DOWN_AFTER = 2;      // jendela lambat berturut-turut sebelum turun
const UP_AFTER = 12;       // jendela lega berturut-turut sebelum naik
const SETTLE = 45;         // frame yang diabaikan setelah ganti resolusi (realokasi buffer)
const GOAL_MS = 1000 / 60; // sasaran minimum: 60 fps (layar 90/120 Hz memakai refresh terukur bila lebih ketat)

export const GOV = Object.freeze({ STEPS, WINDOW, SLOW, FAST, DOWN_AFTER, UP_AFTER, GOAL_MS, VERIFY_GAIN: 0.07, LOCK_FIRST_MS: 30000 });

export class PerfGovernor {
  constructor(glContext, options) {
    this.gl = glContext;
    this.on = options.dynamicResolution !== false;
    const min = options.minRenderScale || 0.6;
    this.maxStep = 0;
    for (let i = 0; i < STEPS.length; i++) if (STEPS[i] >= min - 1e-6) this.maxStep = i;
    this.capMs = 1000 / 144;   // diperbarui VideoSettings.applyFps
    this.ring = new Float32Array(RING);
    this.sorted = new Float32Array(RING);
    this.n = 0; this.head = 0; this.sinceEval = 0; this.settle = 0;
    this.refreshMs = Infinity;
    this.step = 0;
    this.slow = 0; this.fast = 0;
    this.before = 0; this.verify = false;
    this.held = false;   // ditahan di resolusi penuh oleh efek (hold)
    this.t = 0; this.lockUntil = 0; this.lastUp = -1e9; this.fails = 0; this.upFails = 0;
  }

  // Hidupkan/matikan resolusi dinamis saat berjalan; mati = kembali ke resolusi penuh. min = resolusi terendah yang boleh dipakai.
  configure(on, min) {
    this.on = !!on;
    this.maxStep = 0;
    for (let i = 0; i < STEPS.length; i++) if (STEPS[i] >= min - 1e-6) this.maxStep = i;
    if (!this.on || this.step > this.maxStep) this.apply(this.on ? this.maxStep : 0);
  }

  // Efek yang butuh gambar tajam (mod Orbital Railgun): true = resolusi penuh dan penurunan otomatis ditunda; false = penjaga lanjut seperti biasa
  hold(on) {
    on = !!on;
    if (on === this.held) return;
    this.held = on;
    if (on && this.step !== 0) this.apply(0);
  }

  get scale() {
    return STEPS[this.step];
  }

  // Dipanggil sekali per frame dengan selang waktu nyata (ms)
  sample(dt) {
    if (this.held || !this.on || !(dt > 0)) return;
    this.t += dt;
    if (this.settle > 0) { this.settle--; return; }
    this.ring[this.head] = dt;
    this.head = (this.head + 1) % RING;
    if (this.n < RING) this.n++;
    if (++this.sinceEval < WINDOW || this.n < WINDOW * 2) return;
    this.sinceEval = 0;
    this.evaluate();
  }

  evaluate() {
    let sum = 0;
    for (let i = 1; i <= WINDOW; i++) sum += this.ring[(this.head - i + RING) % RING];
    const avg = sum / WINDOW;
    const s = this.sorted.subarray(0, this.n);
    s.set(this.ring.subarray(0, this.n));
    s.sort();
    const p20 = s[Math.floor(this.n * 0.2)];
    this.refreshMs = Math.min(this.refreshMs * 1.002, Math.max(p20, 1000 / 240)); // naik pelan: layar bisa berganti mode
    const target = Math.max(Math.min(this.refreshMs, GOAL_MS), this.capMs), ratio = avg / target;   // tanpa GOAL_MS, GPU yang konsisten lambat dianggap layar 30 Hz

    if (this.verify) {   // hasil penurunan terakhir: harus memperbaiki frame time >= 7%, kalau tidak batalkan
      this.verify = false;
      if (avg > this.before * 0.93 && this.step > 0) {
        this.apply(this.step - 1);   // penyebabnya bukan GPU: diam 30 dtk, lalu 60, 120, ... (maks 10 menit)
        this.lockUntil = this.t + Math.min(600000, 30000 * 2 ** this.fails++);
      }
      return;
    }
    if (ratio > SLOW) { this.slow++; this.fast = 0; } else if (ratio < FAST) { this.fast++; this.slow = 0; } else { this.slow = this.fast = 0; }
    if (this.t < this.lockUntil) return;
    if (this.slow >= DOWN_AFTER && this.step < this.maxStep) {
      if (this.t - this.lastUp < 10000) this.lockUntil = this.t + Math.min(600000, 60000 * 2 ** this.upFails++);   // baru naik lalu lambat lagi: jangan bolak-balik
      this.before = avg; this.verify = true;
      this.apply(this.step + 1);
    } else if (this.fast >= UP_AFTER && this.step > 0) {
      this.lastUp = this.t;
      this.apply(this.step - 1);
    }
  }

  apply(step) {
    this.step = step;
    this.slow = this.fast = 0;
    this.settle = SETTLE;
    this.n = 0; this.head = 0; this.sinceEval = 0;
    this.gl.setRenderScale(STEPS[step]);
  }
}
