const TICK_MS = 50;      // 1 tick Minecraft
const STEP = 0.4;        // laju maksimum per tick (ItemInHandRenderer: clamp(-0.4, 0.4))
const SWAP_BELOW = 0.1;  // benda diganti saat sudah turun di bawah ini

// Animasi ganti benda di tangan ala Minecraft (ItemInHandRenderer.tick): saat slot hotbar berpindah atau
// isinya berubah, benda lama turun ke bawah layar, diganti saat hampir tak terlihat, lalu benda baru naik.
// Diperbarui per tick 50 ms dan diinterpolasi per frame, jadi gerakannya halus di berapa pun FPS.
export class EquipAnim {
  constructor(initial = 0) {
    this.shown = initial;   // id blok yang sedang digambar (0 = tangan kosong)
    this.h = 1;             // tinggi tick ini (0 = turun penuh, 1 = naik penuh)
    this.prev = 1;
    this.acc = 0;
  }

  update(dtMs, selected) {
    this.acc += dtMs;
    let guard = 4; // dt dibatasi loop game, tapi tetap jaga agar tidak berputar lama
    while (this.acc >= TICK_MS && guard-- > 0) {
      this.acc -= TICK_MS;
      this.prev = this.h;
      const target = this.shown === selected ? 1 : 0;
      const d = target - this.h;
      this.h += d > STEP ? STEP : d < -STEP ? -STEP : d;
      if (this.h < SWAP_BELOW && this.shown !== selected) this.shown = selected;
    }
    if (this.acc >= TICK_MS) this.acc = 0;
  }

  // Langsung tampilkan benda terpilih tanpa animasi (dipakai di orang ketiga): tidak turun, tidak naik.
  snap(selected) {
    this.shown = selected;
    this.h = this.prev = 1;
    this.acc = 0;
  }

  // 0..1 terinterpolasi: dikalikan -0,6 untuk offset turun (1 = posisi normal)
  get progress() {
    const p = this.prev + (this.h - this.prev) * (this.acc / TICK_MS);
    return p < 0 ? 0 : p > 1 ? 1 : p;
  }
}
