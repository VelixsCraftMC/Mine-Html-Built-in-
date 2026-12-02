export const MAX_STACK = 64;

// Tumpukan yang sedang dibawa pemain (kursor) di layar inventory. Murni data, tanpa DOM.
// Model ketuk (cocok untuk layar sentuh): ketuk item di kisi = bawa satu tumpukan penuh, ketuk slot = taruh/tukar.
export class Cursor {
  constructor() {
    this.id = 0;
    this.n = 0;
    this.version = 0;
  }

  get empty() { return this.n <= 0; }

  set(id, n) {
    this.n = Math.max(0, Math.min(MAX_STACK, n | 0));
    this.id = this.n > 0 ? id : 0;
    this.version++;
  }

  clear() {
    if (this.n === 0 && this.id === 0) return;
    this.id = 0; this.n = 0;
    this.version++;
  }

  // Ketuk slot inventory i (klik kiri Minecraft): ambil / taruh / gabung bila jenis sama / tukar
  clickSlot(inv, i) {
    const sid = inv.ids[i], sn = inv.counts[i];
    if (this.empty) {
      if (sn > 0) { this.set(sid, sn); inv.set(i, 0, 0); }
      return;
    }
    if (sn === 0) { inv.set(i, this.id, this.n); this.clear(); return; }
    if (sid === this.id) {
      const put = Math.min(MAX_STACK - sn, this.n);
      inv.set(i, sid, sn + put);
      this.set(this.id, this.n - put);
      return;
    }
    const id = this.id, n = this.n;
    inv.set(i, id, n);
    this.set(sid, sn);
  }
}
