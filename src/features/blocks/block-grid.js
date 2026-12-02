import { WorldConfig as W } from "./config.js";

const AREA = 256; // 16 x 16 per lapisan

// Data blok per chunk (kolom 16 x sizeY x 16): satu byte per blok (0 = udara, 1.. = ID dari BlockTypes).
// Chunk yang belum ada dibaca "virtual" dari generator (flat deterministik), jadi tepi dunia tidak berlubang
// dan fisika tetap punya lantai. Chunk yang pernah diubah pemain (edited) tidak pernah dibuang.
//   chunk = { cx, cz, data, top (heightmap per kolom), light (diisi BlockLight), edited }
export class BlockGrid {
  constructor(gen) {
    this.sy = W.sizeY;
    this.gen = gen;
    this.chunks = new Map();
    this.last = null;            // cache chunk terakhir yang dibaca
    this.listeners = [];         // (x, y, z) blok berubah
    this.loadListeners = [];     // (chunk) chunk baru dibuat
    this.unloadListeners = [];   // (chunk) chunk dibuang
    this.shape = null;           // (id, x, y, z, box) -> true bila blok lebih kecil dari satu sel (chest, pintu, model); box diisi kotak mutlaknya
    this.sb = [0, 0, 0, 0, 0, 0];
  }

  static key(cx, cz) {
    return (cx + 32768) * 65536 + (cz + 32768);
  }

  chunkAt(cx, cz) {
    const c = this.last;
    if (c && c.cx === cx && c.cz === cz) return c;
    return this.chunks.get(BlockGrid.key(cx, cz)) || null;
  }

  // Membuat (generasi) chunk bila belum ada; chunk lama yang dipertahankan dikembalikan apa adanya
  ensure(cx, cz) {
    let c = this.chunks.get(BlockGrid.key(cx, cz));
    if (c) return c;
    c = { cx, cz, data: new Uint8Array(AREA * this.sy), top: new Int16Array(AREA), light: null, edited: false };
    this.gen.fill(c);
    this.chunks.set(BlockGrid.key(cx, cz), c);
    for (let k = 0; k < this.loadListeners.length; k++) this.loadListeners[k](c);
    return c;
  }

  // Membuang chunk dari memori bila belum pernah diubah (bisa digenerasi ulang persis sama). true = dibuang.
  drop(cx, cz) {
    const c = this.chunks.get(BlockGrid.key(cx, cz));
    if (!c || c.edited) return false;
    this.chunks.delete(BlockGrid.key(cx, cz));
    this.last = null;
    for (let k = 0; k < this.unloadListeners.length; k++) this.unloadListeners[k](c);
    return true;
  }

  // Blok virtual (chunk belum ada) di ketinggian y
  virtualId(y) {
    return this.gen.idAt(y);
  }

  inRange(x, y, z) {
    return y >= W.minY && y < W.minY + this.sy && this.chunkAt(x >> 4, z >> 4) !== null;
  }

  get(x, y, z) {
    const yi = y - W.minY;
    if (yi < 0 || yi >= this.sy) return 0;
    const cx = x >> 4, cz = z >> 4;
    let c = this.last;
    if (!c || c.cx !== cx || c.cz !== cz) {
      c = this.chunks.get(BlockGrid.key(cx, cz));
      if (!c) return this.gen.idAt(y);
      this.last = c;
    }
    return c.data[(yi << 8) | ((z & 15) << 4) | (x & 15)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== 0;
  }

  // Sel penuh (bukan udara, bukan blok kecil seperti pintu / chest): permukaan atasnya cocok untuk bayangan bulat
  isFull(x, y, z) {
    const id = this.get(x, y, z);
    return id !== 0 && !(this.shape && this.shape(id, x, y, z, this.sb));
  }

  // Kotak AABB mutlak (x0..x1, y0..y1, z0..z1) menumpuk bentuk blok SEBENARNYA (pintu terbuka, chest, model = kotak kecil, bukan sel penuh)?
  // hit (opsional): diisi hit[0] = permukaan atas tertinggi, hit[1] = permukaan bawah terendah dari kotak yang ditumbuk.
  overlapsBox(x0, y0, z0, x1, y1, z1, hit = null) {
    const E = 1e-7, b = this.sb;
    let top = -Infinity, bot = Infinity;
    for (let by = Math.floor(y0); by <= Math.floor(y1 - E); by++)
      for (let bz = Math.floor(z0); bz <= Math.floor(z1 - E); bz++)
        for (let bx = Math.floor(x0); bx <= Math.floor(x1 - E); bx++) {
          const id = this.get(bx, by, bz);
          if (id === 0) continue;
          if (!this.shape || !this.shape(id, bx, by, bz, b)) { b[0] = bx; b[1] = by; b[2] = bz; b[3] = bx + 1; b[4] = by + 1; b[5] = bz + 1; }
          else if (!(b[0] < x1 - E && b[3] > x0 + E && b[1] < y1 - E && b[4] > y0 + E && b[2] < z1 - E && b[5] > z0 + E)) continue;
          if (!hit) return true;
          top = Math.max(top, b[4]); bot = Math.min(bot, b[1]);
        }
    if (hit) { hit[0] = top; hit[1] = bot; }
    return top !== -Infinity;
  }

  // Titik dunia (x, y, z) ada di dalam bentuk blok? hit[0] = permukaan atas bentuk itu (untuk mendarat)
  pointSolid(x, y, z, hit = null) {
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z), id = this.get(bx, by, bz), b = this.sb;
    if (id === 0) return false;
    if (!this.shape || !this.shape(id, bx, by, bz, b)) { b[0] = bx; b[1] = by; b[2] = bz; b[3] = bx + 1; b[4] = by + 1; b[5] = bz + 1; }
    else if (!(x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5])) return false;
    if (hit) hit[0] = b[4];
    return true;
  }

  set(x, y, z, id) {
    const yi = y - W.minY;
    if (yi < 0 || yi >= this.sy) return false;
    const c = this.chunkAt(x >> 4, z >> 4);
    if (!c) return false;
    const col = ((z & 15) << 4) | (x & 15), i = (yi << 8) | col;
    if (c.data[i] === id) return false;
    c.data[i] = id;
    c.edited = true;
    if (id !== 0) {
      if (y > c.top[col]) c.top[col] = y;
    } else if (y === c.top[col]) { // blok tertinggi hilang: cari yang berikutnya ke bawah
      let t = yi - 1;
      while (t >= 0 && c.data[(t << 8) | col] === 0) t--;
      c.top[col] = t + W.minY;
    }
    for (let k = 0; k < this.listeners.length; k++) this.listeners[k](x, y, z);
    return true;
  }

  // y blok padat tertinggi di kolom (x, z); kolom kosong = minY - 1
  topAt(x, z) {
    const c = this.chunkAt(x >> 4, z >> 4);
    return c ? c.top[((z & 15) << 4) | (x & 15)] : this.gen.topY;
  }

  // y kaki pemain yang aman di kolom (x, z): di atas blok tertinggi
  surfaceY(x, z) {
    const t = this.topAt(x, z);
    return t < W.minY ? W.minY + this.sy : t + 1;
  }

  onChange(fn) { this.listeners.push(fn); }
  onLoad(fn) { this.loadListeners.push(fn); }
  onUnload(fn) { this.unloadListeners.push(fn); }

  dispose() {
    this.listeners.length = this.loadListeners.length = this.unloadListeners.length = 0;
    this.chunks.clear();
    this.last = null;
  }
}
