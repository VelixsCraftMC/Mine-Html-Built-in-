import { BlockTypes } from "../blocks/block-types.js";
import { EntityItemModels } from "../blocks/entity-item-registry.js";
import { buildDoorItemModel } from "./door-item.js";
import { hingeFor } from "./door-hinge.js";
import { LEFT, RIGHT, THICK, rotX, rotZ } from "./door-config.js";

EntityItemModels.register("door", buildDoorItemModel);   // ikon + item jatuh + tangan memakai sprite pintu

// Kunci numerik (tanpa string): x,z +-1 juta, y -4..27
const key = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 64 + (y + 4);

function make(x, y, z) {
  // Default Java: facing = north, hinge = left, open = false. upper = half UPPER (false = LOWER)
  return { x, y, z, facing: 0, hinge: LEFT, open: false, upper: false, version: 0 };
}

// Kotak daun pintu (px model 0..16, hadap utara = daun di sisi selatan) -> kotak relatif sel (0..1) diputar sesuai facing.
// Tertutup: daun di sisi dekat pemain. Terbuka: daun menempel dinding sisi engsel (kanan = timur, kiri = barat bila facing utara).
export function doorBox(facing, hinge, open, out) {
  let x0 = 0, x1 = 16, z0 = 16 - THICK, z1 = 16;
  if (open) { z0 = 0; if (hinge === RIGHT) x0 = 16 - THICK; else x1 = THICK; }
  const xa = rotX(facing, x0 - 8, z0 - 8), za = rotZ(facing, x0 - 8, z0 - 8);
  const xb = rotX(facing, x1 - 8, z1 - 8), zb = rotZ(facing, x1 - 8, z1 - 8);
  out[0] = (8 + Math.min(xa, xb)) / 16; out[3] = (8 + Math.max(xa, xb)) / 16;
  out[2] = (8 + Math.min(za, zb)) / 16; out[5] = (8 + Math.max(za, zb)) / 16;
  out[1] = 0; out[4] = 1;
  return out;
}

// Semua pintu di dunia (dua sel per pintu: LOWER dan UPPER, memakai ID blok yang sama). Data = block state Java:
// facing, half, hinge, open. Tersambung ke BlockGrid lewat onChange: blok pintu yang muncul (mis. /setblock) otomatis jadi pintu utuh,
// separuh yang hilang menghapus pasangannya, dan pintu copot bila blok penyangga di bawahnya hilang.
export class DoorStore {
  constructor(grid, blockId) {
    this.grid = grid;
    this.blockId = blockId;
    this.map = new Map();
    this.tmp = [0, 0, 0, 0, 0, 0];
    this.onBroken = null;   // (x, y, z) pintu copot sendiri (penyangga hilang): pemanggil menjatuhkan item
    grid.onChange((x, y, z) => this.sync(x, y, z));
  }

  at(x, y, z) { return this.map.get(key(x, y, z)) || null; }

  partnerOf(c) {
    const p = this.at(c.x, c.y + (c.upper ? -1 : 1), c.z);
    return p && p.upper !== c.upper ? p : null;
  }

  // Blok penuh yang bisa menyangga pintu (bukan udara, bukan blok kecil seperti chest atau pintu lain)
  supports(x, y, z) {
    const id = this.grid.get(x, y, z);
    return id !== 0 && BlockTypes.opaque[id] === 1;
  }

  // Pintu bisa dipasang dengan sel bawah di (x, y, z): ada penyangga, dan sel atasnya kosong
  canPlace(x, y, z) {
    const g = this.grid;
    return this.supports(x, y - 1, z) && g.inRange(x, y + 1, z) && g.get(x, y + 1, z) === 0;
  }

  sync(x, y, z) {
    const isDoor = this.grid.get(x, y, z) === this.blockId, c = this.at(x, y, z);
    if (isDoor && !c) this.create(x, y, z);
    else if (!isDoor && c) this.remove(c);
    const up = this.at(x, y + 1, z);
    if (up && !up.upper && !this.supports(x, y, z)) this.collapse(up);
  }

  // Sel pintu baru tanpa data: di atas pintu LOWER = UPPER (state ikut), selain itu LOWER dan separuh atasnya dibuat otomatis
  create(x, y, z) {
    const g = this.grid, c = make(x, y, z), below = this.at(x, y - 1, z);
    this.map.set(key(x, y, z), c);
    if (below && !below.upper && g.get(x, y - 1, z) === this.blockId) {
      c.upper = true; c.facing = below.facing; c.hinge = below.hinge; c.open = below.open;
      return;
    }
    if (!g.inRange(x, y + 1, z) || g.get(x, y + 1, z) !== 0) { g.set(x, y, z, 0); return; }   // tanpa ruang untuk separuh atas
    g.set(x, y + 1, z, this.blockId);
  }

  // Sel pintu hilang: pasangannya ikut hilang
  remove(c) {
    this.map.delete(key(c.x, c.y, c.z));
    const py = c.upper ? c.y - 1 : c.y + 1, p = this.at(c.x, py, c.z);
    if (p && p.upper !== c.upper) this.grid.set(c.x, py, c.z, 0);
  }

  // Penyangga hilang: seluruh pintu lepas dan jatuh sebagai item (dilaporkan lewat onBroken)
  collapse(lower) {
    const { x, y, z } = lower;
    this.grid.set(x, y, z, 0);
    if (this.onBroken) this.onBroken(x, y, z);
  }

  // Pemain menghancurkan salah satu separuh: kedua separuh hilang. Mengembalikan posisi separuh bawah (tempat item jatuh) atau null.
  breakAt(x, y, z) {
    const c = this.at(x, y, z);
    if (!c) return null;
    const ly = c.upper ? y - 1 : y;
    this.grid.set(x, ly, z, 0);
    return { x, y: ly, z };
  }

  // Klik kanan: buka/tutup kedua separuh. Mengembalikan state open baru.
  toggle(c) {
    const p = this.partnerOf(c), open = !c.open;
    c.open = open; c.version++;
    if (p) { p.open = open; p.version++; }
    return open;
  }

  // Rencana pemasangan pintu di (x, y, z): look = arah pandang pemain (0..3), (hx, hz) = titik klik di dunia
  plan(x, y, z, look, hx, hz) {
    return { facing: look, hinge: hingeFor(this, x, y, z, look, hx, hz) };
  }

  // Terapkan rencana ke pintu yang baru dipasang (kedua separuh), tertutup
  place(x, y, z, plan) {
    for (const c of [this.at(x, y, z), this.at(x, y + 1, z)]) {
      if (!c) continue;
      c.facing = plan.facing; c.hinge = plan.hinge; c.open = false; c.version++;
    }
  }

  // Kotak pintu tertutup menurut rencana (relatif sel), untuk menolak pemasangan di atas pemain
  planBox(plan, out) { return doorBox(plan.facing, plan.hinge, false, out); }

  // Kotak mutlak (koordinat dunia) untuk tabrakan; true bila (x, y, z) adalah pintu
  boxAt(x, y, z, out) {
    const c = this.at(x, y, z);
    if (!c) return false;
    doorBox(c.facing, c.hinge, c.open, out);
    out[0] += x; out[3] += x; out[1] += y; out[4] += y; out[2] += z; out[5] += z;
    return true;
  }

  dispose() {
    this.map.clear();
    this.grid = null;
    this.onBroken = null;
  }
}
