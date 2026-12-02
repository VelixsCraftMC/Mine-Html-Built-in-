import { BlockTypes } from "../blocks/block-types.js";
import { EntityItemModels } from "../blocks/entity-item-registry.js";
import { buildChestItemModel } from "./chest-item.js";
import {
  SLOTS, DX, DZ, SINGLE, LEFT, RIGHT, cw, ccw, opposite, dirIndex, rotX, rotZ, LID_PER_MS
} from "./chest-config.js";

EntityItemModels.register("chest", buildChestItemModel);   // ikon + item jatuh + tangan memakai model 3D chest

// Kunci numerik (tanpa string, dipanggil tiap frame oleh fisika): x,z +-1 juta, y -4..27
const key = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 64 + (y + 4);

function make(x, y, z) {
  return {
    x, y, z,
    facing: 0,                       // arah depan (gembok), 0..3 = U/T/S/B
    type: SINGLE,
    ids: new Uint8Array(SLOTS),      // isi: ID blok per slot
    counts: new Uint8Array(SLOTS),
    open: 0,                         // 0..1 bukaan tutup (animasi)
    viewers: 0,                      // jumlah layar container yang membukanya
    version: 0                       // naik tiap isi/jenis berubah
  };
}

// Kotak chest (px model 0..16) diputar sesuai arah hadap -> kotak relatif sel (0..1), ditulis ke out [x0,y0,z0,x1,y1,z1].
// Single 14 x 14 x 14 piksel; double memanjang sampai tepi sel di sisi sambungannya (sama dengan model chest_left/right).
export function chestBox(c, out) {
  const ax0 = c.type === RIGHT ? 0 : 1, ax1 = c.type === LEFT ? 16 : 15, k = c.facing;
  const xa = rotX(k, ax0 - 8, 1 - 8), za = rotZ(k, ax0 - 8, 1 - 8);
  const xb = rotX(k, ax1 - 8, 15 - 8), zb = rotZ(k, ax1 - 8, 15 - 8);
  out[0] = (8 + Math.min(xa, xb)) / 16; out[3] = (8 + Math.max(xa, xb)) / 16;
  out[2] = (8 + Math.min(za, zb)) / 16; out[5] = (8 + Math.max(za, zb)) / 16;
  out[1] = 0; out[4] = 14 / 16;
  return out;
}

// Semua chest di dunia: arah hadap, single/kiri/kanan, isi 27 slot, dan animasi tutup. Menyambung dengan BlockGrid lewat onChange,
// jadi chest yang muncul lewat /setblock tetap punya data, dan chest yang hilang datanya dibuang.
// Aturan double chest = ChestBlock Minecraft: dua chest single sejajar (menghadap sama) di sisi kiri/kanan menyatu.
export class ChestStore {
  constructor(grid, blockId) {
    this.grid = grid;
    this.blockId = blockId;
    this.map = new Map();
    this.moving = new Set();    // chest yang tutupnya sedang bergerak
    this.tmp = [0, 0, 0, 0, 0, 0];
    grid.onChange((x, y, z) => this.sync(x, y, z));
  }

  at(x, y, z) {
    return this.map.get(key(x, y, z)) || null;
  }

  sync(x, y, z) {
    const isChest = this.grid.get(x, y, z) === this.blockId, k = key(x, y, z), c = this.map.get(k);
    if (isChest && !c) this.map.set(k, make(x, y, z));
    else if (!isChest && c) { this.detach(c); this.map.delete(k); }
  }

  // Chest hilang: pasangannya kembali single
  detach(c) {
    const p = this.partnerOf(c);
    if (p) { p.type = SINGLE; p.version++; }
    this.moving.delete(c);
  }

  // Arah dari chest LEFT/RIGHT menuju pasangannya
  static linkDir(c) {
    return c.type === LEFT ? cw(c.facing) : ccw(c.facing);
  }

  partnerOf(c) {
    if (c.type === SINGLE) return null;
    const d = ChestStore.linkDir(c), p = this.at(c.x + DX[d], c.y, c.z + DZ[d]);
    return p && p.facing === c.facing && p.type === opposite(c.type) ? p : null;
  }

  // Arah hadap chest single di sebelah (x,y,z) menurut arah d, atau -1 (hanya chest single yang bisa disambung)
  candidate(x, y, z, d) {
    const p = this.at(x + DX[d], y, z + DZ[d]);
    return p && p.type === SINGLE ? p.facing : -1;
  }

  // Rencana pemasangan chest baru di (x,y,z). look = arah pandang pemain (0..3), (nx, nz) = normal sisi blok yang diklik.
  // Chest menghadap pemain. Jongkok + klik sisi samping chest = menyambung ke chest itu saja; tidak jongkok = menyambung otomatis.
  plan(x, y, z, look, sneaking, nx, nz) {
    let facing = (look + 2) & 3, type = SINGLE;
    if (sneaking && (nx !== 0 || nz !== 0)) {
      const toward = dirIndex(-nx, -nz), pf = this.candidate(x, y, z, toward);
      if (pf >= 0 && (pf & 1) !== (toward & 1)) { facing = pf; type = ccw(pf) === toward ? RIGHT : LEFT; }
    }
    if (type === SINGLE && !sneaking) {
      if (facing === this.candidate(x, y, z, cw(facing))) type = LEFT;
      else if (facing === this.candidate(x, y, z, ccw(facing))) type = RIGHT;
    }
    return { facing, type };
  }

  // Terapkan rencana ke chest yang baru dipasang, dan ubah pasangannya menjadi sisi yang berlawanan
  place(x, y, z, plan) {
    const c = this.at(x, y, z);
    if (!c) return null;
    c.facing = plan.facing; c.type = plan.type; c.version++;
    if (c.type !== SINGLE) {
      const d = ChestStore.linkDir(c), p = this.at(x + DX[d], y, z + DZ[d]);
      if (p && p.type === SINGLE && p.facing === c.facing) { p.type = opposite(c.type); p.version++; }
      else c.type = SINGLE;
    }
    return c;
  }

  // Isi chest diambil semua (untuk dijatuhkan saat chest dihancurkan). Mengembalikan [[id, jumlah], ...].
  takeContents(c) {
    const out = [];
    for (let i = 0; i < SLOTS; i++) {
      if (c.counts[i] > 0) out.push([c.ids[i], c.counts[i]]);
      c.ids[i] = 0; c.counts[i] = 0;
    }
    c.version++;
    return out;
  }

  // Tertutup blok padat di atasnya (chest atau pasangannya)? Tidak bisa dibuka (aturan Minecraft)
  blocked(c) {
    const p = this.partnerOf(c), g = this.grid;
    const solid = (x, y, z) => { const id = g.get(x, y + 1, z); return id !== 0 && BlockTypes.opaque[id] === 1; };
    return solid(c.x, c.y, c.z) || (p !== null && solid(p.x, p.y, p.z));
  }

  // Tampilan isi untuk layar container: kelompok chest dari atas ke bawah (double: kiri dulu lalu kanan)
  view(c) {
    const p = this.partnerOf(c);
    if (!p) return { title: "Chest", rows: 3, groups: [c] };
    return { title: "Large Chest", rows: 6, groups: c.type === LEFT ? [c, p] : [p, c] };
  }

  openBy(c) {
    const p = this.partnerOf(c);
    for (const k of p ? [c, p] : [c]) { k.viewers++; this.moving.add(k); }
  }

  closeBy(c) {
    const p = this.partnerOf(c);
    for (const k of p ? [c, p] : [c]) { k.viewers = Math.max(0, k.viewers - 1); this.moving.add(k); }
  }

  // Animasi tutup: membuka 0,5 detik saat ada yang melihat, menutup lagi saat tak ada
  update(dtMs) {
    if (this.moving.size === 0) return;
    const step = dtMs * LID_PER_MS;
    for (const c of this.moving) {
      const t = c.viewers > 0 ? 1 : 0;
      c.open = t > c.open ? Math.min(t, c.open + step) : Math.max(t, c.open - step);
      if (c.open === t) this.moving.delete(c);
    }
  }

  // Kotak mutlak (koordinat dunia) untuk tabrakan; mengisi out dan mengembalikan true bila (x,y,z) adalah chest
  boxAt(x, y, z, out) {
    const c = this.at(x, y, z);
    if (!c) return false;
    chestBox(c, out);
    out[0] += x; out[3] += x; out[1] += y; out[4] += y; out[2] += z; out[5] += z;
    return true;
  }

  // Kotak relatif sel untuk outline bidikan, atau null
  boxRel(x, y, z) {
    const c = this.at(x, y, z);
    return c ? chestBox(c, this.tmp) : null;
  }

  dispose() {
    this.map.clear();
    this.moving.clear();
    this.grid = null;
  }
}
