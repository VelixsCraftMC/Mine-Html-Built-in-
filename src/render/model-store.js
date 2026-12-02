import { rotX, rotZ } from "../features/chest/chest-config.js";

// Kunci numerik (tanpa string): x,z +-1 juta, y -4..27
const key = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 64 + (y + 4);

// Semua blok bentuk "model" di dunia: arah hadap (0..3 = U/T/S/B, model Blockbench menghadap utara) dan kotak tabrakan.
// Menyambung ke BlockGrid lewat onChange, jadi blok yang muncul lewat /setblock tetap punya data, dan yang hilang datanya dibuang.
export class ModelBlockStore {
  constructor(grid, ids) {
    this.grid = grid;
    this.ids = ids;                 // Map numId -> def (blok bentuk model)
    this.map = new Map();
    this.byDef = new Map();         // numId -> Set instance (untuk renderer)
    ids.forEach((d, id) => this.byDef.set(id, new Set()));
    this.tmp = [0, 0, 0, 0, 0, 0];
    grid.onChange((x, y, z) => this.sync(x, y, z));
  }

  isModel(id) { return this.ids.has(id); }
  at(x, y, z) { return this.map.get(key(x, y, z)) || null; }

  sync(x, y, z) {
    const id = this.grid.get(x, y, z), k = key(x, y, z), c = this.map.get(k);
    if (c && c.id !== id) { this.byDef.get(c.id).delete(c); this.map.delete(k); }
    if (this.ids.has(id) && !this.map.has(k)) {
      const n = { x, y, z, id, facing: 0 };
      this.map.set(k, n); this.byDef.get(id).add(n);
    }
  }

  // Arah hadap diatur setelah blok dipasang (menghadap pemain bila jenisnya facing)
  place(x, y, z, facing) {
    const c = this.at(x, y, z);
    if (c) c.facing = facing & 3;
    return c;
  }

  // Kotak model (px 0..16, dijepit ke sel) diputar sesuai arah hadap -> kotak relatif sel 0..1 di out
  box(c, out) {
    const b = this.ids.get(c.id).modelData.bounds, k = c.facing;
    const cl = v => Math.max(0, Math.min(16, v));
    const xa = rotX(k, cl(b[0]) - 8, cl(b[2]) - 8), za = rotZ(k, cl(b[0]) - 8, cl(b[2]) - 8);
    const xb = rotX(k, cl(b[3]) - 8, cl(b[5]) - 8), zb = rotZ(k, cl(b[3]) - 8, cl(b[5]) - 8);
    out[0] = (8 + Math.min(xa, xb)) / 16; out[3] = (8 + Math.max(xa, xb)) / 16;
    out[2] = (8 + Math.min(za, zb)) / 16; out[5] = (8 + Math.max(za, zb)) / 16;
    out[1] = cl(b[1]) / 16; out[4] = Math.max(out[1] + 1 / 16, cl(b[4]) / 16);
    return out;
  }

  // Kotak mutlak untuk tabrakan; true bila (x, y, z) adalah blok model
  boxAt(x, y, z, out) {
    const c = this.at(x, y, z);
    if (!c) return false;
    this.box(c, out);
    out[0] += x; out[3] += x; out[1] += y; out[4] += y; out[2] += z; out[5] += z;
    return true;
  }

  boxRel(x, y, z) {
    const c = this.at(x, y, z);
    return c ? this.box(c, this.tmp) : null;
  }

  dispose() {
    this.map.clear();
    this.byDef.forEach(s => s.clear());
    this.grid = null;
  }
}
