import { WorldConfig as W } from "./config.js";

const SECTION = 16;   // tinggi satu section (blok); random tick dihitung per section, seperti Minecraft

// Random tick rumput ala Minecraft Java (SpreadingSnowyDirtBlock / GrassBlock). Tiap tick game (50 ms, 20 per detik) setiap section 16 x 16 x 16
// di tiap chunk yang disimulasikan memilih TEPAT W.randomTickSpeed sel acak (Java: gamerule randomTickSpeed, bawaan 3). Bila selnya grass block:
//  1. Ada blok yang menutup cahaya (opaque) tepat di atasnya -> berubah jadi dirt.
//  2. Selain itu, bila cahaya di atas selnya >= 9: 4 kali memilih sel acak di kotak 3 x 5 x 3 di sekitarnya
//     (x, z: -1..+1; y: -3..+1, lihat grassSpreadUp/Down di config.js). Bila sel itu dirt dan blok di atasnya
//     tidak menutup cahaya -> berubah jadi grass block.
// Dirt tidak berubah sendiri; hanya menjadi grass lewat grass di dekatnya. Waktu kejadian acak, tidak ada jeda pasti.
// Dunia ini belum punya air/salju/siang-malam, jadi cahaya = cahaya langit dari BlockLight dan aturan air/salju belum berlaku.
export class GrassSpread {
  // ids = { grass, dirt, opaque: Uint8Array } (opaque[id] = 1 menutup cahaya; air (0) tidak pernah menutup)
  constructor(grid, light, chunks, ids, rng = Math.random) {
    this.grid = grid;
    this.light = light;
    this.chunks = chunks;
    this.grass = ids.grass;
    this.dirt = ids.dirt;
    this.opaque = ids.opaque;
    this.rng = rng;
    this.speed = W.randomTickSpeed;   // bisa diubah lewat /gamerule randomTickSpeed <n>
    this.acc = 0;
    this.enabled = this.grass !== 0 && this.dirt !== 0;
  }

  // Sel (x, y, z) tidak tertutup blok penghalang cahaya di atasnya?
  open(x, y, z) {
    const a = this.grid.get(x, y + 1, z);
    return a === 0 || !this.opaque[a];
  }

  update(dtMs) {
    if (!this.enabled) return;
    this.acc = Math.min(this.acc + dtMs, W.tickMs * W.maxTicksPerFrame);
    while (this.acc >= W.tickMs) {
      this.acc -= W.tickMs;
      this.tick();
    }
  }

  // Satu tick game: tiap section (16 lapis y) di tiap chunk aktif mendapat tepat `speed` random tick pada sel acak di dalam section itu
  tick() {
    const r = this.rng, sy = this.grid.sy, sections = Math.ceil(sy / SECTION);
    for (const c of this.chunks.active.values()) {
      if (!this.chunks.inSimulation(c.cx, c.cz)) continue;
      for (let s = 0; s < sections; s++) {
        const y0 = W.minY + s * SECTION, h = Math.min(SECTION, sy - s * SECTION);
        for (let i = 0; i < this.speed; i++) {
          this.randomTick((c.cx << 4) + ((r() * 16) | 0), y0 + ((r() * h) | 0), (c.cz << 4) + ((r() * 16) | 0));
        }
      }
    }
  }

  randomTick(x, y, z) {
    const g = this.grid;
    if (g.get(x, y, z) !== this.grass) return;
    if (!this.open(x, y, z)) { g.set(x, y, z, this.dirt); return; }   // tertutup: mati jadi dirt
    if (this.light.level(x, y + 1, z) < 9) return;                     // terlalu gelap untuk menjalar
    const r = this.rng;
    for (let n = 0; n < 4; n++) {
      const tx = x + ((r() * 3) | 0) - 1, ty = y + ((r() * (W.grassSpreadUp + W.grassSpreadDown + 1)) | 0) - W.grassSpreadDown, tz = z + ((r() * 3) | 0) - 1;
      if (g.get(tx, ty, tz) === this.dirt && this.open(tx, ty, tz)) g.set(tx, ty, tz, this.grass);
    }
  }

  dispose() {
    this.grid = this.light = this.chunks = this.opaque = null;
  }
}
