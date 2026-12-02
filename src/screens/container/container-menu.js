const MAX = 64;
const HOT = 9, INV = 36;

// Logika isi layar container (murni data, tanpa DOM). Slot dialamati (kind, index):
//   "c"   = slot chest 0..rows*9-1 (double chest = dua chest: 27 pertama dari chest atas, 27 berikutnya dari yang bawah)
//   "inv" = slot Inventory pemain 0..35 (0-8 hotbar, 9-35 tas)
// Kursor (tumpukan yang dibawa) ada di menu. Aturan klik = Minecraft Java: kiri ambil/taruh/gabung/tukar, kanan separuh / satu.
export class ContainerMenu {
  constructor(inv, groups) {
    this.inv = inv;
    this.groups = groups;           // chest-chest (objek ChestStore) dari atas ke bawah
    this.size = groups.length * 27;
    this.cid = 0;
    this.cn = 0;
    this.version = 0;
  }

  get empty() { return this.cn <= 0; }

  id(k, i) { return k === "c" ? this.groups[(i / 27) | 0].ids[i % 27] : this.inv.ids[i]; }
  n(k, i) { return k === "c" ? this.groups[(i / 27) | 0].counts[i % 27] : this.inv.counts[i]; }

  put(k, i, id, n) {
    n = Math.max(0, Math.min(MAX, n | 0));
    if (k === "c") {
      const g = this.groups[(i / 27) | 0], j = i % 27;
      g.ids[j] = n > 0 ? id : 0; g.counts[j] = n; g.version++;
    } else this.inv.set(i, id, n);
    this.version++;
  }

  clearCursor() { this.cid = 0; this.cn = 0; this.version++; }

  // Klik kiri (right = false) atau kanan pada slot
  click(k, i, right) {
    const sid = this.id(k, i), sn = this.n(k, i);
    if (this.cn === 0) {
      if (sn === 0) return;
      const take = right ? Math.ceil(sn / 2) : sn;
      this.cid = sid; this.cn = take;
      this.put(k, i, sid, sn - take);
    } else if (sn === 0 || sid === this.cid) {
      const put = Math.min(MAX - sn, right ? 1 : this.cn);
      if (put > 0) {
        this.put(k, i, this.cid, sn + put);
        this.cn -= put;
        if (this.cn === 0) this.cid = 0;
      }
    } else {                                   // beda jenis: tukar
      const id = this.cid, n = this.cn;
      this.put(k, i, id, n);
      this.cid = sid; this.cn = sn;
    }
    this.version++;
  }

  // Daftar tujuan pindah cepat: dari chest -> tas pemain (hotbar dulu, dari slot terakhir), dari tas -> chest (dari slot pertama)
  targets(k) {
    const t = [];
    if (k === "c") { for (let i = HOT - 1; i >= 0; i--) t.push(["inv", i]); for (let i = INV - 1; i >= HOT; i--) t.push(["inv", i]); }
    else for (let i = 0; i < this.size; i++) t.push(["c", i]);
    return t;
  }

  // Pindah seluruh tumpukan slot ke sisi seberang (shift-klik / ketuk 2x): gabung ke sejenis dulu, lalu slot kosong.
  quickMove(k, i) {
    const id = this.id(k, i);
    let n = this.n(k, i);
    if (n === 0) return;
    const t = this.targets(k);
    for (let pass = 0; pass < 2 && n > 0; pass++) {
      for (let j = 0; j < t.length && n > 0; j++) {
        const [tk, ti] = t[j], tn = this.n(tk, ti);
        if (pass === 0 ? !(tn > 0 && this.id(tk, ti) === id && tn < MAX) : tn !== 0) continue;
        const put = Math.min(n, MAX - tn);
        this.put(tk, ti, id, tn + put);
        n -= put;
      }
    }
    this.put(k, i, id, n);
  }

  // Tombol angka 1-9 di atas slot: tukar isi slot dengan slot hotbar h
  hotbarSwap(k, i, h) {
    if (k === "inv" && i === h) return;
    const id = this.id(k, i), n = this.n(k, i), hid = this.inv.ids[h], hn = this.inv.counts[h];
    this.put(k, i, hid, hn);
    this.inv.set(h, id, n);
    this.version++;
  }
}
