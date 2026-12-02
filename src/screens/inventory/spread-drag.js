import { StackOps } from "../../features/inventory/stack-ops.js";

// Seret sambil membawa tumpukan = sebar merata ke slot yang dilewati (klik kiri + seret Minecraft).
// Slot hanya ikut bila kosong atau sejenis dan belum penuh, dan jumlah slot tidak boleh melebihi jumlah item
// (tiap slot minimal dapat 1). Pratinjau dihitung tiap slot bertambah; isi inventory baru berubah saat jari diangkat.
export class SpreadDrag {
  constructor(inv, cursor) {
    this.inv = inv;
    this.id = cursor.id;
    this.total = cursor.n;
    this.slots = [];
    this.put = new Map();
    this.left = cursor.n;
    this.version = 0;
  }

  // Dua slot atau lebih = benar-benar menyebar; satu slot = ketukan biasa
  get active() { return this.slots.length > 1; }

  // true bila slot i baru ikut
  add(i) {
    if (this.slots.indexOf(i) >= 0 || this.total <= this.slots.length || !StackOps.canJoin(this.inv, i, this.id)) return false;
    this.slots.push(i);
    const r = StackOps.spreadPlan(this.inv, this.id, this.total, this.slots);
    this.put = r.put;
    this.left = r.left;
    this.version++;
    return true;
  }

  // Terapkan saat jari diangkat. Dihitung ulang dari isi inventory SAAT ITU (item bisa saja terpungut selama menyeret),
  // jadi tidak ada item yang tertimpa atau hilang.
  commit(cursor) {
    const slots = this.slots.filter(i => StackOps.canJoin(this.inv, i, this.id));
    if (slots.length === 0) return;
    const r = StackOps.spreadPlan(this.inv, this.id, this.total, slots);
    r.put.forEach((c, i) => this.inv.set(i, this.id, c));
    cursor.set(this.id, r.left);   // sisa 0 = kursor kosong
  }
}
