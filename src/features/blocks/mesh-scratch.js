// Penampung simpul mesh chunk yang dipakai ulang tiap pembangunan (tanpa alokasi per chunk, jadi tanpa tekanan GC).
// Satu simpul = 20 byte (sebelumnya 36 byte dalam 4 buffer float terpisah):
//   0..11  posisi  float32 x3     12..15 uv  uint16 x2 (dinormalisasi 0..1)
//   16..18 normal  int8 x3 (dinormalisasi, +-127 = +-1)               19 shade  uint8 (dinormalisasi 0..1)
// Satu sisi (quad) = 4 simpul; enam titik segitiga diambil dari index buffer bersama (lihat chunk-gpu.js).
export const VERTEX_BYTES = 20;
export const QUAD_BYTES = VERTEX_BYTES * 4;

export class FaceBuffer {
  constructor(quads = 512) {
    this.quads = 0;      // jumlah quad terisi
    this.cap = 0;
    this.alloc(quads);
  }

  alloc(cap, keep = null) {
    const buf = new ArrayBuffer(cap * QUAD_BYTES), u8 = new Uint8Array(buf);
    if (keep) u8.set(keep.subarray(0, this.quads * QUAD_BYTES));
    this.cap = cap;
    this.u8 = u8;
    this.f32 = new Float32Array(buf);
    this.u16 = new Uint16Array(buf);
    this.i8 = new Int8Array(buf);
  }

  reset() {
    this.quads = 0;
  }

  // Pastikan ada tempat untuk satu quad lagi (menggandakan kapasitas bila penuh)
  room() {
    if (this.quads >= this.cap) this.alloc(this.cap * 2, this.u8);
  }

  // Menulis simpul k (0..3) dari quad yang sedang dibangun
  put(k, px, py, pz, u, v, nx, ny, nz, shade) {
    const b = (this.quads * 4 + k) * VERTEX_BYTES, f = b >> 2, h = b >> 1;
    this.f32[f] = px; this.f32[f + 1] = py; this.f32[f + 2] = pz;
    this.u16[h + 6] = (u * 65535 + 0.5) | 0;
    this.u16[h + 7] = (v * 65535 + 0.5) | 0;
    this.i8[b + 16] = nx * 127; this.i8[b + 17] = ny * 127; this.i8[b + 18] = nz * 127;
    const s = (shade * 255 + 0.5) | 0;
    this.u8[b + 19] = s > 255 ? 255 : s;
  }

  commit() {
    this.quads++;
  }
}
