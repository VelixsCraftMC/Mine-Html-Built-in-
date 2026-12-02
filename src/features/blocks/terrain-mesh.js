import { WorldConfig as W } from "./config.js";
import { buildChunkMesh } from "./chunk-mesher.js";
import { ChunkGpu } from "./chunk-gpu.js";
import { BlockGrid } from "./block-grid.js";
import { updateFrustum, boxVisible, drawFacing } from "./chunk-cull.js";
import { GameClock } from "../../core/clock/game-clock.js";

// Anggaran waktu membangun mesh per frame (ms). Pembangunan yang tertunda dilanjutkan di frame berikutnya, yang terdekat
// ke pemain lebih dulu, sehingga satu frame tidak pernah tersendat oleh banyak chunk sekaligus (fps stabil).
// Minimal satu chunk selalu dibangun per frame agar antrean pasti habis. Perubahan blok oleh pemain (urgent) tidak ditunda.
// (nilainya W.buildBudgetMs: 3 ms bawaan; Infinity pada Chunk Builder: Fully Blocking)
const URGENT_RANGE = 12;   // blok; jangkauan pemain 5, sisanya cadangan

// Mesh chunk yang ditampilkan (diatur ChunkManager lewat show/hide). Perubahan blok atau cahaya menandai chunk
// (dan tetangga di tepi) untuk dibangun ulang. Chunk yang baru pertama kali di-mesh memudar masuk (fade-in).
export class TerrainMesh {
  constructor(gl, grid, res, light) {
    this.gl = gl;
    this.grid = grid;
    this.res = res;
    this.light = light;
    this.gpu = new ChunkGpu(gl);
    this.entries = new Map(); // key -> { cx, cz, mesh, born, alpha }
    this.dirty = new Set();   // key chunk yang perlu dibangun ulang (dicicil per frame)
    this.urgent = new Set();  // key chunk yang berubah karena blok dipasang/dihancurkan: dibangun di frame yang sama
    this.fading = [];         // dipakai ulang tiap frame
    this.pcx = 0; this.pcz = 0;
    this.px = 0; this.pz = 0;   // posisi kamera (blok); perubahan dekat kamera = urgent
    grid.onChange((x, y, z) => this.mark(x, z));
    // Cahaya berubah di kotak (x0..x1, z0..z1): semua chunk yang tersentuh (+1 sel tetangga) dibangun ulang
    light.onChange((x0, x1, z0, z1) => this.markBox(x0 - 1, x1 + 1, z0 - 1, z1 + 1));
  }

  has(cx, cz) {
    return this.entries.has(BlockGrid.key(cx, cz));
  }

  show(cx, cz) {
    const k = BlockGrid.key(cx, cz);
    if (this.entries.has(k)) return;
    this.entries.set(k, { cx, cz, mesh: null, born: null, alpha: 1, lod: 0 });
    this.dirty.add(k);
  }

  hide(cx, cz) {
    const k = BlockGrid.key(cx, cz), e = this.entries.get(k);
    if (!e) return;
    this.gpu.release(e.mesh);
    this.entries.delete(k);
    this.dirty.delete(k);
    this.urgent.delete(k);
  }

  meshedCount() {
    let n = 0;
    for (const e of this.entries.values()) if (e.mesh) n++;
    return n;
  }

  // Blok di (x, z) berubah: chunknya (dan tetangga bila di tepi) dibangun segera bila dekat kamera (ulah pemain);
  // perubahan jauh (mis. rumput menjalar acak) dicicil lewat anggaran waktu supaya tidak menumpuk di satu frame
  mark(x, z) {
    const cx = x >> 4, cz = z >> 4, mx = x & 15, mz = z & 15;
    const u = Math.abs(x - this.px) <= URGENT_RANGE && Math.abs(z - this.pz) <= URGENT_RANGE;
    this.markChunk(cx, cz, u);
    if (mx === 0) this.markChunk(cx - 1, cz, u);
    if (mx === 15) this.markChunk(cx + 1, cz, u);
    if (mz === 0) this.markChunk(cx, cz - 1, u);
    if (mz === 15) this.markChunk(cx, cz + 1, u);
  }

  markBox(x0, x1, z0, z1) {
    for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) this.markChunk(cx, cz, false);
  }

  markChunk(cx, cz, urgent = false) {
    const k = BlockGrid.key(cx, cz);
    if (!this.entries.has(k)) return;
    if (urgent) this.urgent.add(k);
    else if (!this.urgent.has(k)) this.dirty.add(k);
  }

  build(k, now) {
    const e = this.entries.get(k);
    if (!e) return;
    this.version = (this.version | 0) + 1;   // SunShadow menggambar ulang shadow map bila mesh berubah
    e.lod = this.lodOf(e);
    const data = buildChunkMesh(this.grid, this.light, this.res.tiles, e.cx, e.cz, e.lod);
    if (data) e.mesh = this.gpu.upload(e.mesh, data);
    else { this.gpu.release(e.mesh); e.mesh = null; }
    if (e.born === null) e.born = now; // fade-in hanya saat pertama muncul, bukan tiap dibangun ulang
  }

  // 1 = low poly bila chunk sejauh lowPolyDistance atau lebih dari chunk pemain
  lodOf(e) {
    return Math.max(Math.abs(e.cx - this.pcx), Math.abs(e.cz - this.pcz)) >= W.lowPolyDistance ? 1 : 0;
  }

  // Pemain pindah chunk: chunk yang tingkat detailnya berubah dibangun ulang (dicicil, terdekat dulu)
  refreshLod() {
    for (const [k, e] of this.entries) if (e.mesh && e.lod !== this.lodOf(e) && !this.urgent.has(k)) this.dirty.add(k);
  }

  // Semua mesh dibangun ulang (mis. Smooth Lighting diganti); dicicil lewat anggaran waktu, terdekat dulu
  rebuildAll() {
    for (const [k, e] of this.entries) if (e.mesh && !this.urgent.has(k)) this.dirty.add(k);
  }

  // Chunk tertunda terdekat ke chunk pemain (pcx, pcz); undefined bila antrean kosong
  nearestDirty() {
    let best, bd = Infinity;
    for (const k of this.dirty) {
      const e = this.entries.get(k);
      if (!e) { this.dirty.delete(k); continue; }
      const dx = e.cx - this.pcx, dz = e.cz - this.pcz, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  rebuild(now) {
    this.light.flush();   // semua perubahan blok frame ini -> satu kali hitung cahaya (kotak digabung); lalu mesh memakai cahaya baru
    if (this.urgent.size) {
      for (const k of this.urgent) { this.dirty.delete(k); this.build(k, now); }
      this.urgent.clear();
    }
    if (this.dirty.size === 0) return;
    const t0 = performance.now();
    do {
      const k = this.nearestDirty();
      if (k === undefined) break;
      this.dirty.delete(k);
      this.build(k, now);
    } while (this.dirty.size > 0 && performance.now() - t0 < W.buildBudgetMs);
  }

  render(camera) {
    const gl = this.gl, now = GameClock.now, fading = this.fading, cam = camera.position;
    this.px = cam[0]; this.pz = cam[2];
    const pcx = Math.floor(cam[0] / W.chunk), pcz = Math.floor(cam[2] / W.chunk);
    const moved = pcx !== this.pcx || pcz !== this.pcz;
    this.pcx = pcx; this.pcz = pcz;
    if (moved) this.refreshLod();
    this.rebuild(now); // sebelum menggambar: blok yang baru hancur langsung hilang di frame yang sama
    this.res.shadowTerrain = true;   // hanya mesh terrain yang memakai shadow map (item/partikel memakai ruang model lain)
    this.res.use(camera);
    updateFrustum(camera.viewProjMatrix);
    // Sisi depan mesh chunk berurutan searah jarum jam (sudah diverifikasi terhadap matriks kamera): sisi belakang
    // dibuang GPU sebelum rasterisasi. State dikembalikan di akhir karena renderer lain mengandalkan culling mati.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW);
    fading.length = 0;
    for (const e of this.entries.values()) {
      if (!e.mesh || !boxVisible(e.mesh.box)) continue; // di luar kerucut pandang: tidak digambar
      const t = W.chunkFadeMs > 0 ? (now - e.born) / W.chunkFadeMs : 1;   // 0 = Chunk Fade: None
      if (t >= 1) { drawFacing(gl, e.mesh, cam); continue; } // sisi membelakangi kamera dilewati
      e.alpha = t * t * (3 - 2 * t); // smoothstep
      fading.push(e);
    }
    if (fading.length) this.drawFading(fading, cam);
    this.res.shadowTerrain = false;
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.frontFace(gl.CCW);
  }

  // Chunk yang sedang memudar: lintasan 1 hanya menulis depth, lintasan 2 melukis warna bercampur alpha di permukaan
  // terdekat saja (tanpa sisi dalam yang ikut tembus), jadi hasilnya satu lapis rata seperti Sodium fade-in.
  drawFading(list, cam) {
    const gl = this.gl, two = W.improvedTransparency;   // Improved Transparency mati: tanpa lintasan depth, blend langsung
    if (two) {
      gl.colorMask(false, false, false, false);
      for (let i = 0; i < list.length; i++) drawFacing(gl, list[i].mesh, cam);
      gl.colorMask(true, true, true, true);
    }
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (two) { gl.depthMask(false); gl.depthFunc(gl.LEQUAL); }
    for (let i = 0; i < list.length; i++) {
      this.res.setAlpha(list[i].alpha);
      drawFacing(gl, list[i].mesh, cam);
    }
    if (two) { gl.depthFunc(gl.LESS); gl.depthMask(true); }
    gl.disable(gl.BLEND);
    this.res.setAlpha(1);
  }

  dispose() {
    this.entries.forEach(e => this.gpu.release(e.mesh));
    this.entries.clear();
    this.dirty.clear();
    this.urgent.clear();
    this.fading.length = 0;
    this.gpu.dispose();
  }
}
