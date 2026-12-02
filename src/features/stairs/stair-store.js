import { BlockTypes } from "../blocks/block-types.js";
import { EntityItemModels } from "../blocks/entity-item-registry.js";
import { buildStairItemModel } from "./stair-item.js";
import { BOTTOM, PLAYER_HALF as HW, PLAYER_HEIGHT as HH } from "./stair-config.js";
import { computeShape, shapeData } from "./stair-shape.js";

EntityItemModels.register("stairs", buildStairItemModel);   // ikon + item jatuh + tangan memakai model 3D tangga

// Kunci numerik (tanpa string, dipanggil tiap frame oleh fisika): x,z +-1 juta, y -4..27
const key = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 64 + (y + 4);

// Semua tangga di dunia: arah naik (facing), half (bottom / top), dan jenis blok. Bentuk (lurus / sudut) dihitung dari tetangga tiap kali
// dibutuhkan (StairBlock.getStairsShape), jadi selalu mengikuti sekitarnya. Menyambung ke BlockGrid lewat onChange, seperti bed.
export class StairStore {
  constructor(grid) {
    this.grid = grid;
    this.isStair = new Uint8Array(256);   // isStair[numId] = 1 bila blok itu tangga
    BlockTypes.defs.forEach(d => { if (d && d.properties.entity === "stairs" && d.entityData) this.isStair[d.numId] = 1; });
    this.map = new Map();
    this.at = (x, y, z) => this.map.get(key(x, y, z)) || null;
    this.tmp = [0, 0, 0, 0, 0, 0];
    grid.onChange((x, y, z) => this.sync(x, y, z));
    this.onLoad = ch => this.dirtyChunk(ch);
    grid.loadListeners.push(this.onLoad);
  }

  make(x, y, z, id) { return { x, y, z, id, facing: 0, half: BOTTOM, dirty: true, cache: null, ao: null }; }

  sync(x, y, z) {
    const id = this.grid.get(x, y, z), k = key(x, y, z), c = this.map.get(k);
    if (id !== 0 && this.isStair[id]) { if (!c) this.map.set(k, this.make(x, y, z, id)); else c.id = id; }
    else if (c) this.map.delete(k);
    this.dirtyAround(x, y, z);
  }

  // Mesh tersimpan (renderer) tangga di sekitar sel yang berubah dibangun ulang: bentuk sudut dan AO bergantung pada tetangga
  dirtyAround(x, y, z) {
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const c = this.map.get(key(x + dx, y + dy, z + dz));
      if (c) c.dirty = true;
    }
  }

  dirtyChunk(ch) {
    for (const c of this.map.values()) if (Math.abs((c.x >> 4) - ch.cx) <= 1 && Math.abs((c.z >> 4) - ch.cz) <= 1) c.dirty = true;
  }

  shape(c) { return computeShape(this.at, c); }
  data(c) { return shapeData(c.half, c.facing, this.shape(c)); }

  // Memasang: grid.set(x,y,z,id) sudah dipanggil (onChange membuat datanya); mengatur arah + half
  place(x, y, z, facing, half) {
    const c = this.at(x, y, z);
    if (c) { c.facing = facing & 3; c.half = half; }
    this.dirtyAround(x, y, z);
    return c;
  }

  // Kotak mutlak untuk tabrakan / bidikan; true bila (x,y,z) adalah tangga.
  // probe (opsional) = b => jarak (>= 0) bila kotak b kena (pemain menumpuk / sinar mengenai), -1 bila tidak: yang kena terdekat dipilih,
  // tidak ada yang kena = kotak jauh (tidak kena apa-apa). Tanpa probe = kotak pembatas sel penuh (item jatuh, kamera).
  boxAt(x, y, z, out, probe = null) {
    const c = this.at(x, y, z);
    if (!c) return false;
    let best = null, bt = Infinity;
    if (probe) {
      const t = this.tmp;
      for (const b of this.data(c).boxes) {
        t[0] = b[0] + x; t[1] = b[1] + y; t[2] = b[2] + z; t[3] = b[3] + x; t[4] = b[4] + y; t[5] = b[5] + z;
        const d = probe(t);
        if (d >= 0 && d < bt) { bt = d; best = b; }
      }
      if (!best) { for (let i = 0; i < 6; i++) out[i] = -1e6; return true; }
    }
    if (!best) { out[0] = x; out[1] = y; out[2] = z; out[3] = x + 1; out[4] = y + 1; out[5] = z + 1; return true; }
    out[0] = best[0] + x; out[1] = best[1] + y; out[2] = best[2] + z; out[3] = best[3] + x; out[4] = best[4] + y; out[5] = best[5] + z;
    return true;
  }

  // Bentuk garis seleksi: daftar kotak relatif sel (lempeng + anak tangga), atau null bila bukan tangga
  shapeRel(x, y, z) {
    const c = this.at(x, y, z);
    return c ? this.data(c).boxes : null;
  }

  // Pemain (kotak 0,6 x 1,8 di kaki p) menumpuk bentuk tangga ini?
  hitsPlayer(x, y, z, p) {
    const c = this.at(x, y, z);
    return !!c && this.data(c).boxes.some(b => p[0] - HW < x + b[3] && p[0] + HW > x + b[0] && p[1] < y + b[4] && p[1] + HH > y + b[1] &&
      p[2] - HW < z + b[5] && p[2] + HW > z + b[2]);
  }

  dispose() {
    const i = this.grid.loadListeners.indexOf(this.onLoad);
    if (i >= 0) this.grid.loadListeners.splice(i, 1);
    this.map.clear();
    this.grid = null;
  }
}
