import { WorldConfig as W, DetailChunks } from "./config.js";
import { BlockGrid } from "./block-grid.js";

const NO_FOCUS = -1e9;

// Mengatur chunk di sekitar pemain (jarak persegi, satuan chunk dari chunk pemain). Saat Free Cam aktif ada satu titik tengah lagi (kamera):
// jarak sebuah chunk = yang terdekat dari kedua titik, jadi dunia juga muncul di sekitar kamera dan di sekitar karakter tidak dibuang.
//   chunkDistance       chunk digenerasi (data + cahaya); di luar chunkDistance + unloadMargin dibuang (bila belum diubah)
//   renderDistance      chunk digambar (mesh); mesh dibuang di luarnya
//   simulationDistance  dipakai ItemDrops (lihat inSimulation) untuk item jatuh dan entitas
// Chunk baru digenerasi paling dekat dulu, genPerFrame per frame, lalu memudar masuk lewat TerrainMesh.
export class ChunkManager {
  constructor(grid, terrain) {
    this.grid = grid;
    this.terrain = terrain;
    this.active = new Map(); // key -> { cx, cz } chunk yang sedang dimuat
    this.queue = [];         // chunk menunggu digenerasi (terdekat dulu)
    this.head = 0;
    this.pcx = NaN;
    this.pcz = NaN;
    this.fcx = NO_FOCUS;   // titik tengah kedua (kamera Free Cam); NO_FOCUS = tidak ada
    this.fcz = NO_FOCUS;
  }

  get loaded() {
    return this.active.size;
  }

  // focus (opsional): posisi [x, y, z] titik tengah kedua, mis. kamera Free Cam
  update(player, focus = null) {
    const pcx = Math.floor(player.pos[0] / W.chunk), pcz = Math.floor(player.pos[2] / W.chunk);
    const fcx = focus ? Math.floor(focus[0] / W.chunk) : NO_FOCUS, fcz = focus ? Math.floor(focus[2] / W.chunk) : NO_FOCUS;
    if (pcx !== this.pcx || pcz !== this.pcz || fcx !== this.fcx || fcz !== this.fcz) this.plan(pcx, pcz, fcx, fcz);
    this.generate();
  }

  // Jarak berubah (Video Settings): susun ulang chunk dimuat/dibuang pada update berikutnya
  replan() {
    this.pcx = NaN;
  }

  // Jarak chunk (cx, cz) ke titik tengah terdekat (pemain, atau kamera Free Cam bila ada)
  near(cx, cz) {
    const d = ChunkManager.dist(cx, cz, this.pcx, this.pcz);
    return this.fcx === NO_FOCUS ? d : Math.min(d, ChunkManager.dist(cx, cz, this.fcx, this.fcz));
  }

  static dist(cx, cz, pcx, pcz) {
    return Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
  }

  // Pemain pindah chunk: buang yang terlalu jauh, atur mesh sesuai jarak gambar, susun antrean generasi
  plan(pcx, pcz, fcx = NO_FOCUS, fcz = NO_FOCUS) {
    this.pcx = pcx;
    this.pcz = pcz;
    this.fcx = fcx;
    this.fcz = fcz;
    const keep = W.chunkDistance + W.unloadMargin;
    for (const [k, c] of this.active) {
      const d = this.near(c.cx, c.cz);
      if (d > keep) {
        this.terrain.hide(c.cx, c.cz);
        this.grid.drop(c.cx, c.cz);
        this.active.delete(k);
      } else if (d > W.renderDistance) {
        this.terrain.hide(c.cx, c.cz);
      } else {
        this.terrain.show(c.cx, c.cz);
      }
    }
    const q = [], r = W.chunkDistance, seen = new Set(), centers = fcx === NO_FOCUS ? [[pcx, pcz]] : [[pcx, pcz], [fcx, fcz]];
    for (const [ccx, ccz] of centers) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const cx = ccx + dx, cz = ccz + dz, k = BlockGrid.key(cx, cz);
          if (this.active.has(k) || seen.has(k)) continue;
          seen.add(k);
          q.push({ cx, cz, d: dx * dx + dz * dz });
        }
      }
    }
    q.sort((a, b) => a.d - b.d);
    this.queue = q;
    this.head = 0;
  }

  generate() {
    for (let n = 0; n < W.genPerFrame && this.head < this.queue.length; n++) {
      const { cx, cz } = this.queue[this.head++];
      const k = BlockGrid.key(cx, cz);
      if (this.active.has(k)) continue;
      const c = this.grid.ensure(cx, cz); // chunk yang pernah diubah dipakai lagi apa adanya
      this.active.set(k, { cx, cz });
      if (this.near(cx, cz) <= W.renderDistance) this.terrain.show(cx, cz);
      if (c.edited) { // tetangga di-mesh sebelum chunk ini ada: bangun ulang agar tepinya sesuai
        this.terrain.markChunk(cx - 1, cz); this.terrain.markChunk(cx + 1, cz);
        this.terrain.markChunk(cx, cz - 1); this.terrain.markChunk(cx, cz + 1);
      }
    }
  }

  // Chunk (cx, cz) cukup dekat untuk bayangan bulat dan blok non-solid (belum mendekati tepi jarak simulasi)?
  inDetail(cx, cz) {
    return this.near(cx, cz) < DetailChunks;
  }

  // Chunk (cx, cz) dalam jarak simulasi dari pemain?
  inSimulation(cx, cz) {
    return this.near(cx, cz) <= W.simulationDistance * W.entityScale;   // Entity Distance: 100% = simulationDistance
  }

  dispose() {
    this.active.clear();
    this.queue = [];
    this.grid = this.terrain = null;
  }
}
