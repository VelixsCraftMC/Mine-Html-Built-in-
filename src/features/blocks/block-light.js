import { WorldConfig as W } from "./config.js";
import { BlockTypes } from "./block-types.js";

const RADIUS = 15;          // cahaya paling jauh menjalar 15 blok
const MERGE_MAX = 47;       // kotak tertunda hanya digabung bila hasilnya tidak lebih lebar dari ini (blok)
const AMBIENT = 0.04;       // lantai kecerahan (gua gelap tetap samar)
const NB = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Kurva kecerahan Minecraft: level 15 = 1.0, level 7 sekitar 0.18, level 0 gelap (ditambah ambient kecil).
const CURVE = new Float32Array(16);
for (let i = 0; i < 16; i++) {
  const f = i / 15;
  CURVE[i] = AMBIENT + (1 - AMBIENT) * (f / (4 - 3 * f));
}

// Cahaya langit (skylight) per sel, level 0..15, disimpan di chunk.light:
//  - sel di atas blok tertinggi sebuah kolom = 15 (terbuka ke langit)
//  - menjalar ke segala arah turun 1 per blok; turun lurus dari level 15 tetap 15
// Chunk baru (flat) langsung diisi dari heightmap tanpa perhitungan. Blok berubah: hanya kotak 31 x 31 (semua tinggi)
// di sekitarnya dihitung ulang di buffer kerja lalu disalin ke chunk yang ada. Chunk yang belum ada dianggap virtual.
export class BlockLight {
  constructor(grid) {
    this.grid = grid;
    this.sy = grid.sy;
    this.listeners = [];
    this.T = new Uint8Array(0);   // level kerja
    this.S = new Uint8Array(0);   // 1 = padat
    this.topCol = new Int16Array(0);
    this.queue = new Int32Array(1 << 16);
    this.tail = 0;
    this.pending = [];   // kotak [x0, x1, z0, z1] yang perlu dihitung ulang; digabung lalu diproses sekali per frame (flush)
    grid.onLoad(c => this.initChunk(c));
    grid.onChange((x, y, z) => this.invalidate(x - RADIUS, x + RADIUS, z - RADIUS, z + RADIUS));
  }

  // Menandai kotak perlu dihitung ulang. Kotak yang saling tumpang tindih digabung, jadi menghancurkan/memasang banyak blok
  // berdekatan dalam satu frame = satu kali hitung, bukan satu kali per blok. Hasilnya dipakai setelah flush() (TerrainMesh.rebuild).
  invalidate(x0, x1, z0, z1) {
    const P = this.pending;
    for (let i = 0; i < P.length; i++) {
      const b = P[i];
      if (x0 > b[1] || x1 < b[0] || z0 > b[3] || z1 < b[2]) continue;
      const nx0 = Math.min(x0, b[0]), nx1 = Math.max(x1, b[1]), nz0 = Math.min(z0, b[2]), nz1 = Math.max(z1, b[3]);
      if (nx1 - nx0 > MERGE_MAX || nz1 - nz0 > MERGE_MAX) continue;   // gabungan terlalu besar: biarkan terpisah
      b[0] = nx0; b[1] = nx1; b[2] = nz0; b[3] = nz1;
      return;
    }
    P.push([x0, x1, z0, z1]);
  }

  // Hitung semua kotak tertunda (dipanggil sebelum mesh dibangun agar cahaya sudah baru)
  flush() {
    const P = this.pending;
    if (P.length === 0) return;
    this.pending = [];
    for (let i = 0; i < P.length; i++) this.recompute(P[i][0], P[i][1], P[i][2], P[i][3]);
  }

  // Dipanggil dengan (x0, x1, z0, z1) kotak yang cahayanya berubah
  onChange(fn) {
    this.listeners.push(fn);
  }

  // Isi cahaya chunk baru dari heightmap. Bila tetangga yang dipertahankan pernah diubah, hitung ulang agar cahaya nyambung.
  initChunk(c) {
    const L = c.light = new Uint8Array(c.data.length), top = c.top;
    for (let yi = 0; yi < this.sy; yi++) {
      const y = yi + W.minY, o = yi << 8;
      for (let col = 0; col < 256; col++) L[o + col] = y > top[col] ? 15 : 0;
    }
    const g = this.grid;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = (dx || dz) ? g.chunkAt(c.cx + dx, c.cz + dz) : null;
        if (n && n.edited) { near = true; break; }
      }
    }
    if (near) this.recompute(c.cx * 16 - RADIUS, c.cx * 16 + 15 + RADIUS, c.cz * 16 - RADIUS, c.cz * 16 + 15 + RADIUS);
  }

  // Level cahaya di sel (x, y, z). Di atas dunia: 15, di bawah dasar: 0, chunk belum ada: nilai virtual.
  level(x, y, z) {
    if (y >= W.minY + this.sy) return 15;
    if (y < W.minY) return 0;
    const c = this.grid.chunkAt(x >> 4, z >> 4);
    if (!c || !c.light) return this.grid.virtualId(y) !== 0 ? 0 : 15;
    return c.light[((y - W.minY) << 8) | ((z & 15) << 4) | (x & 15)];
  }

  // Brightness 0..1 (kurva Minecraft) untuk level yang boleh pecahan (rata-rata 4 sel)
  static brightness(level) {
    const i = Math.floor(level), f = level - i;
    return i >= 15 ? CURVE[15] : CURVE[i] + (CURVE[i + 1] - CURVE[i]) * f;
  }

  push(i) {
    if (this.tail === this.queue.length) {
      const q = new Int32Array(this.queue.length * 2);
      q.set(this.queue);
      this.queue = q;
    }
    this.queue[this.tail++] = i;
  }

  // y blok penghalang cahaya tertinggi di kolom (x, z): blok non-opaque (pintu, chest) dilewati; kolom tanpa penghalang = minY - 1
  lightTop(x, z) {
    const g = this.grid;
    let t = g.topAt(x, z);
    while (t >= W.minY) {
      const id = g.get(x, t, z);
      if (id !== 0 && BlockTypes.opaque[id] !== 0) break;
      t--;
    }
    return t;
  }

  // Hitung ulang kotak (x0..x1, z0..z1). Wilayah kerja = kotak + cincin 1 sel (hanya dibaca sebagai sumber cahaya).
  recompute(x0, x1, z0, z1) {
    const g = this.grid, sy = this.sy, rx = x0 - 1, rz = z0 - 1;
    const bw = x1 - x0 + 3, bd = z1 - z0 + 3, layer = bw * bd, n = layer * sy;
    if (this.T.length < n) { this.T = new Uint8Array(n); this.S = new Uint8Array(n); }
    if (this.topCol.length < layer) this.topCol = new Int16Array(layer);
    const T = this.T, S = this.S, topCol = this.topCol;
    for (let z = 0; z < bd; z++) for (let x = 0; x < bw; x++) topCol[z * bw + x] = this.lightTop(rx + x, rz + z);
    // 1) isi: sel terbuka dalam kotak = 15, padat/terlindung = 0; cincin memakai level yang sudah ada
    for (let y = 0; y < sy; y++) {
      const wy = y + W.minY;
      for (let z = 0; z < bd; z++) {
        const inZ = z > 0 && z < bd - 1;
        for (let x = 0; x < bw; x++) {
          const i = y * layer + z * bw + x, wx = rx + x, wz = rz + z;
          const id = g.get(wx, wy, wz);
          S[i] = id !== 0 && BlockTypes.opaque[id] !== 0 ? 1 : 0;   // pintu/chest (opaque false) tidak menghalangi cahaya
          T[i] = (inZ && x > 0 && x < bw - 1) ? (wy > topCol[z * bw + x] ? 15 : 0) : this.level(wx, wy, wz);
        }
      }
    }
    // 2) benih: tiap sel dengan level > 1 (kotak + cincin) langsung menjalar ke tetangganya; hanya sel yang levelnya
    //    NAIK yang masuk antrean. Sel langit terbuka (level 15 dikelilingi 15) tidak menambah apa pun ke antrean.
    this.tail = 0;
    for (let i = 0; i < n; i++) if (T[i] > 1) this.spread(i, T[i], T, S, bw, bd, layer, sy);
    // 3) menjalar; hanya sel di dalam kotak yang boleh ditulis
    for (let head = 0; head < this.tail; head++) {
      const i = this.queue[head], lv = T[i];
      if (lv > 1) this.spread(i, lv, T, S, bw, bd, layer, sy);
    }
    // 4) salin ke chunk yang ada; catat kotak sel yang BENAR-BENAR berubah (hanya itu yang perlu membangun ulang mesh)
    let cx0 = Infinity, cx1 = -Infinity, cz0 = Infinity, cz1 = -Infinity;
    for (let z = 1; z < bd - 1; z++) {
      for (let x = 1; x < bw - 1; x++) {
        const wx = rx + x, wz = rz + z, c = g.chunkAt(wx >> 4, wz >> 4);
        if (!c || !c.light) continue;
        const col = ((wz & 15) << 4) | (wx & 15), L = c.light;
        let diff = false;
        for (let y = 0; y < sy; y++) {
          const v = T[y * layer + z * bw + x], o = (y << 8) | col;
          if (L[o] !== v) { L[o] = v; diff = true; }
        }
        if (diff) { if (wx < cx0) cx0 = wx; if (wx > cx1) cx1 = wx; if (wz < cz0) cz0 = wz; if (wz > cz1) cz1 = wz; }
      }
    }
    if (cx0 === Infinity) return;   // cahaya tidak berubah sama sekali: tidak ada chunk yang perlu dibangun ulang
    for (let k = 0; k < this.listeners.length; k++) this.listeners[k](cx0, cx1, cz0, cz1);
  }

  // Menjalarkan cahaya sel i (level lv) ke 6 tetangga; tetangga yang naik dimasukkan ke antrean. Tanpa alokasi.
  spread(i, lv, T, S, bw, bd, layer, sy) {
    const y = (i / layer) | 0, r = i - y * layer, z = (r / bw) | 0, x = r - z * bw;
    const down = lv === 15 ? 15 : lv - 1, side = lv - 1;
    let j, nl;
    if (x > 1)      { j = i - 1;     if (!S[j] && side > T[j]) { T[j] = side; this.push(j); } }
    if (x < bw - 2) { j = i + 1;     if (!S[j] && side > T[j]) { T[j] = side; this.push(j); } }
    if (z > 1)      { j = i - bw;    if (!S[j] && side > T[j]) { T[j] = side; this.push(j); } }
    if (z < bd - 2) { j = i + bw;    if (!S[j] && side > T[j]) { T[j] = side; this.push(j); } }
    if (y < sy - 1) { j = i + layer; if (!S[j] && side > T[j]) { T[j] = side; this.push(j); } }
    if (y > 0)      { j = i - layer; nl = down; if (!S[j] && nl > T[j]) { T[j] = nl; this.push(j); } }
  }

  dispose() {
    this.listeners.length = 0;
    this.pending.length = 0;
    this.T = this.S = this.topCol = this.queue = this.grid = null;
  }
}
