import { SurvivalConfig as S } from "./config.js";

// Progres menghancurkan blok di Survival (Minecraft Java: Breaking).
// delta per tick = kecepatan / kekerasan / 30 (100 bila butuh alat tapi tanpa alat); di udara kecepatan dibagi 5.
// Tangan kosong: dirt 0,75 dtk, grass block 0,9 dtk, chest 3,75 dtk. Kekerasan < 0 (bedrock) = tidak bisa dihancurkan.
// Progres 0..1 menjadi retakan destroy_stage_0..9 (stage = floor(progres * 10)). Lepas tahan / ganti blok = progres kembali 0.
export class BlockBreak {
  constructor() {
    this.has = false;
    this.x = this.y = this.z = 0;
    this.progress = 0;
    this.delay = 0;           // ms tersisa sebelum blok berikutnya boleh mulai
  }

  // Tahan dilepas / target hilang / bukan Survival: retakan hilang (jeda setelah blok pecah tetap berjalan)
  reset() {
    this.has = false;
    this.progress = 0;
  }

  // Dipanggil tiap frame dunia berjalan
  tick(dtMs) {
    if (this.delay > 0) this.delay = Math.max(0, this.delay - dtMs);
  }

  // Satu langkah saat tombol hancurkan ditahan di blok (x, y, z). true = blok pecah sekarang.
  step(dtMs, x, y, z, hardness, onGround, needTool = false) {
    if (!this.has || x !== this.x || y !== this.y || z !== this.z) {
      this.has = true; this.x = x; this.y = y; this.z = z;
      this.progress = 0;
    }
    if (hardness < 0 || this.delay > 0 || !(dtMs > 0)) return false;
    if (hardness === 0) this.progress = 1;
    else {
      const speed = onGround ? S.breaking.speed : S.breaking.speed / S.breaking.airborneDiv;
      const div = needTool ? S.breaking.noHarvestDiv : S.breaking.harvestDiv;
      this.progress += speed / hardness / div * (dtMs / S.tickMs);
    }
    if (this.progress < 1 - 1e-6) return false;   // toleransi pembulatan desimal: dirt tepat 15 tick
    this.reset();
    this.delay = S.breaking.delayTicks * S.tickMs;
    return true;
  }

  // Tahap retakan 0..9, atau -1 bila belum ada progres
  get stage() {
    return this.has && this.progress > 0 ? Math.min(S.breaking.stages - 1, Math.floor(this.progress * S.breaking.stages)) : -1;
  }
}
