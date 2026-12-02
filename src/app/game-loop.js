// Loop requestAnimationFrame (VSync mati: lihat schedule). tick(dtMs) dipanggil tiap frame dengan dt dibatasi (tab di-background, lag).
// maxFps > 0 = batas FPS: frame yang datang terlalu cepat dilewati (render + tick sama-sama dilewati; dt tetap waktu NYATA sejak tick
// terakhir, jadi fisika dan animasi tidak melambat). Jadwal memakai target waktu yang bergeser (bukan selisih dari frame terakhir),
// sehingga di layar 90/120/144 Hz rata-ratanya tetap tepat di batas, bukan jatuh ke separuhnya.
// Error di dalam tick dicatat saja, loop tetap jalan.
const SLACK_MS = 2;   // frame boleh datang sedikit lebih awal dari target (jitter rAF)

// Batas FPS yang berlaku. Tanpa Force FPS: maksimum 144 (layar HP 60-144 Hz; frame lebih banyak tidak tampil, hanya membebani CPU/GPU).
// Dengan Force FPS: 200-300 (maxFps di bawah 200 dinaikkan ke 200, 0 = tanpa batas dari pemain = 300).
// Hanya Lock FPS yang bisa lebih tinggi (300-4000), dan hanya bila pemain memilihnya sendiri.
export const FPS_CAP = Object.freeze({ normal: 144, forceMin: 200, forceMax: 300, lockMin: 300, lockMax: 4000, lockStep: 100 });
// Lock FPS (pilihan pemain, 300-4000) menimpa semuanya: dipakai apa adanya, tetap dijepit ke lockMax.
export function fpsCap(maxFps, force, lock = 0) {
  if (lock >= FPS_CAP.lockMin) return Math.min(lock, FPS_CAP.lockMax);
  if (force) return maxFps > 0 ? Math.max(FPS_CAP.forceMin, Math.min(FPS_CAP.forceMax, maxFps)) : FPS_CAP.forceMax;
  return maxFps > 0 ? Math.min(maxFps, FPS_CAP.normal) : FPS_CAP.normal;
}

export class GameLoop {
  constructor(tick, maxDtMs = 100, maxFps = 0) {
    this.tick = tick;
    this.maxDtMs = maxDtMs;
    this.minMs = 1000 / fpsCap(maxFps, false);   // selalu ada batas (lihat fpsCap)
    this.due = 0;
    this.last = 0;
    this.id = null;
    this.tid = 0;
    this.gen = 0;   // pesan MessageChannel lama (tidak bisa dibatalkan) diabaikan setelah cancel()
    this.running = false;
    this.vsync = true;   // false = tidak menunggu refresh layar (lihat schedule)
    this.force = false;  // Force FPS: tunggu sisa < 5 ms dengan MessageChannel (bukan setTimeout yang dibulatkan >= 4 ms), supaya 200+ fps tercapai
    this.boundFrame = this.frame.bind(this);
    const ch = this.ch = new MessageChannel();   // pemanggil ulang tanpa jeda (setTimeout minimal 4 ms bila bersarang)
    ch.port1.onmessage = e => { if (e.data === this.gen) this.frame(); };
  }

  // VSync mati: frame dijadwalkan segera (MessageChannel) atau lewat setTimeout bila batas FPS membuat harus menunggu, jadi bisa lebih
  // cepat dari refresh layar. Layar tetap hanya menampilkan satu frame per refresh. Tab tersembunyi selalu kembali ke rAF (berhenti, hemat baterai).
  setVsync(on) {
    this.vsync = !!on;
    if (this.running) { this.cancel(); this.schedule(); }
  }

  schedule() {
    if (!this.running) return;
    if (this.vsync || document.hidden) { this.id = requestAnimationFrame(this.boundFrame); return; }
    const wait = this.minMs ? this.due - performance.now() - SLACK_MS : 0;
    if (wait > (this.force ? 5 : 1)) this.tid = setTimeout(this.boundFrame, wait);
    else this.ch.port2.postMessage(this.gen);
  }

  cancel() {
    if (this.id !== null) cancelAnimationFrame(this.id);
    if (this.tid) clearTimeout(this.tid);
    this.id = null; this.tid = 0;
    this.gen++;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = this.due = performance.now();
    this.schedule();
  }

  frame() {
    const now = performance.now();
    if (this.minMs && now < this.due - SLACK_MS) {   // belum waktunya: tunggu frame berikutnya
      this.schedule();
      return;
    }
    if (this.minMs) {
      this.due += this.minMs;
      if (this.due < now - this.minMs) this.due = now;   // tertinggal jauh (lag / tab background): mulai dari sekarang
    }
    const raw = now - this.last, dt = Math.min(raw, this.maxDtMs);   // raw = selang nyata (untuk PerfStats), dt = dibatasi untuk fisika
    this.last = now;
    try {
      this.tick(dt, raw);
    } catch (err) {
      console.error("[MineHTML Loop Safe Error]", err);
    }
    this.schedule();
  }

  stop() {
    this.running = false;
    this.cancel();
  }
}
