// Pengukur performa NYATA: mencatat selang waktu tiap frame (rAF/loop) dan waktu kerja thread utama di dalam tick.
// Tidak ada angka karangan: semua dihitung dari performance.now() pada frame yang benar-benar berjalan.
//   frame ms  = selang antar dua frame (mentah, tidak dibatasi 100 ms seperti dt game)
//   work ms   = waktu JavaScript di thread utama untuk satu tick (update + perintah GL). Perintah GL berjalan async di GPU,
//               jadi work kecil + frame ms besar berarti menunggu GPU / layar, bukan CPU.
// Tanpa alokasi per frame (ring Float32Array). Statistik dihitung saat diminta (summary), bukan tiap frame.
const RING = 600;   // ~10 detik pada 60 fps

export class PerfStats {
  constructor() {
    this.frames = new Float32Array(RING);
    this.work = new Float32Array(RING);
    this.sorted = new Float32Array(RING);
    this.n = 0; this.head = 0;
    this.worst = 0;        // frame terlama sejak reset (ms)
    this.total = 0;        // jumlah frame sejak reset
    this.since = performance.now();
  }

  sample(frameMs, workMs) {
    if (!(frameMs > 0)) return;
    this.frames[this.head] = frameMs;
    this.work[this.head] = workMs > 0 ? workMs : 0;
    this.head = (this.head + 1) % RING;
    if (this.n < RING) this.n++;
    this.total++;
    if (frameMs > this.worst) this.worst = frameMs;
  }

  reset() {
    this.n = 0; this.head = 0; this.worst = 0; this.total = 0;
    this.since = performance.now();
  }

  // Ringkasan frame dalam jendela `ms` terakhir (bawaan 1 detik; dibatasi isi ring). fps dari jumlah frame / waktu nyata.
  summary(ms = 1000) {
    const out = { fps: 0, avgMs: 0, workMs: 0, lowFps: 0, worstMs: this.worst, count: 0 };
    if (!this.n) return out;
    let t = 0, w = 0, c = 0;
    for (let i = 1; i <= this.n; i++) {
      const idx = (this.head - i + RING) % RING, f = this.frames[idx];
      if (t + f > ms && c > 0) break;
      t += f; w += this.work[idx]; this.sorted[c++] = f;
    }
    const s = this.sorted.subarray(0, c).sort();
    const p99 = s[Math.min(c - 1, Math.floor(c * 0.99))];   // 1% frame terlambat
    out.count = c;
    out.avgMs = t / c;
    out.workMs = w / c;
    out.fps = 1000 / out.avgMs;
    out.lowFps = 1000 / p99;
    return out;
  }
}
