import { BlockTypes } from "../blocks/block-types.js";
import { EntityItemModels } from "../blocks/entity-item-registry.js";
import { buildBedItemModel } from "./bed-item.js";
import { DX, DZ, FOOT, HEAD, BED_HEIGHT, BED_BASE_Y, BED_LEG } from "./bed-config.js";

EntityItemModels.register("bed", buildBedItemModel);   // ikon + item jatuh + tangan memakai model 3D bed

// Kunci numerik (tanpa string, dipanggil tiap frame oleh fisika): x,z +-1 juta, y -4..27
const key = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 64 + (y + 4);

function make(x, y, z, id) {
  return { x, y, z, id, facing: 0, part: FOOT, version: 0 };
}

// Semua bed di dunia: arah (facing = dari foot ke head), bagian (foot / head), dan jenis blok (warna). Menyambung dengan BlockGrid lewat
// onChange, jadi bed yang muncul lewat /setblock tetap punya data, dan bed yang hilang datanya dibuang.
// Satu bed = dua sel: foot di sel tempat diklik, head di sel searah pandang pemain (BedBlock.getStateForPlacement).
export class BedStore {
  constructor(grid) {
    this.grid = grid;
    this.isBed = new Uint8Array(256);        // isBed[numId] = 1 bila blok itu bed
    BlockTypes.defs.forEach(d => { if (d && d.properties.entity === "bed" && d.entityData) this.isBed[d.numId] = 1; });
    this.map = new Map();
    this.tmp = [0, 0, BED_HEIGHT * 0];
    grid.onChange((x, y, z) => this.sync(x, y, z));
  }

  at(x, y, z) {
    return this.map.get(key(x, y, z)) || null;
  }

  sync(x, y, z) {
    const id = this.grid.get(x, y, z), k = key(x, y, z), c = this.map.get(k);
    if (id !== 0 && this.isBed[id]) {
      if (!c) this.map.set(k, make(x, y, z, id));
      else if (c.id !== id) { c.id = id; c.version++; }
    } else if (c) this.map.delete(k);
  }

  // Bagian lain bed ini (sel di sebelah menurut facing), atau null bila tidak ada / tidak cocok
  partnerOf(c) {
    const d = c.facing, s = c.part === FOOT ? 1 : -1, p = this.at(c.x + DX[d] * s, c.y, c.z + DZ[d] * s);
    return p && p.facing === c.facing && p.part !== c.part ? p : null;
  }

  // Sel head dari bed yang berisi c (c = foot atau head); null bila pasangannya tidak ada
  headOf(c) {
    if (c.part === HEAD) return c;
    const p = this.partnerOf(c);
    return p && p.part === HEAD ? p : null;
  }

  // Memasang bed utuh: foot di (x,y,z), head di sel searah facing. Memanggil grid.set dua kali (data dibuat onChange) lalu mengatur arah.
  // Pemanggil sudah memeriksa kedua sel kosong. Mengembalikan foot.
  place(x, y, z, facing, id) {
    const hx = x + DX[facing], hz = z + DZ[facing];
    this.grid.set(x, y, z, id);
    this.grid.set(hx, y, hz, id);
    const foot = this.at(x, y, z), head = this.at(hx, y, hz);
    if (!foot || !head) return null;
    foot.facing = head.facing = facing;
    foot.part = FOOT; head.part = HEAD;
    foot.version++; head.version++;
    return foot;
  }

  // Kotak kasur (relatif sel): 16 x 6 x 16 piksel di y 3..9 (BedBlock.BASE). Dasar dipakai tabrakan, bidikan, dan retakan.
  boxRel(x, y, z) {
    if (!this.at(x, y, z)) return null;
    const b = this.tmp;
    b[0] = 0; b[1] = BED_BASE_Y; b[2] = 0; b[3] = 1; b[4] = BED_HEIGHT; b[5] = 1;
    return b;
  }

  // Kotak mutlak (koordinat dunia) untuk tabrakan; mengisi out dan mengembalikan true bila (x,y,z) adalah bed
  boxAt(x, y, z, out) {
    if (!this.at(x, y, z)) return false;
    out[0] = x; out[1] = y + BED_BASE_Y; out[2] = z; out[3] = x + 1; out[4] = y + BED_HEIGHT; out[5] = z + 1;
    return true;
  }

  // Bentuk garis seleksi seperti Java (BedBlock.getShape): kasur + dua kaki 3 px di sudut ujung LUAR bagian ini
  // (sisi yang membelakangi pasangannya: foot di belakang, head di depan). Daftar kotak relatif sel, atau null bila bukan bed.
  shapeRel(x, y, z) {
    const c = this.at(x, y, z);
    if (!c) return null;
    const outer = c.part === FOOT ? (c.facing + 2) & 3 : c.facing, L = BED_LEG, H = 1 - L, out = [[0, BED_BASE_Y, 0, 1, BED_HEIGHT, 1]];
    // outer: 0 utara (z = 0), 1 timur (x = 1), 2 selatan (z = 1), 3 barat (x = 0)
    const xs = outer === 1 ? [[H, 1]] : outer === 3 ? [[0, L]] : [[0, L], [H, 1]];
    const zs = outer === 0 ? [[0, L]] : outer === 2 ? [[H, 1]] : [[0, L], [H, 1]];
    for (const [x0, x1] of xs) for (const [z0, z1] of zs) out.push([x0, 0, z0, x1, L, z1]);
    return out;
  }

  dispose() {
    this.map.clear();
    this.grid = null;
  }
}
