const HOTBAR = 9;
const SLOTS = 36;
export const OFFHAND = 36;   // slot tangan kiri (offhand): di luar 36 slot biasa, jadi add()/canAdd() tidak mengisinya sendiri
const TOTAL = 37;
const MAX_STACK = 64;

// Inventori pemain 36 slot seperti Minecraft: slot 0-8 = hotbar, 9-35 = tas utama (3 baris x 9).
// Tiap slot = satu jenis blok (ID angka dari BlockTypes) + jumlah. version naik tiap ada perubahan,
// jadi tampilan cukup membandingkan angka itu.
export class Inventory {
  constructor() {
    this.ids = new Uint8Array(TOTAL);
    this.counts = new Uint8Array(TOTAL);
    this.selected = 0;
    this.version = 0;
    this.offhandEnabled = true;   // false (Controls > Offhand Slot OFF): tangan kiri mati, swapOffhand() tidak berbuat apa-apa
  }

  get size() { return HOTBAR; }   // jumlah slot hotbar (yang tampil di HUD dan bisa dipilih)
  get total() { return SLOTS; }   // seluruh slot, termasuk tas utama

  // Menambah n blok: menumpuk ke slot yang sama dulu, lalu slot kosong pertama (hotbar lebih dulu).
  // Mengembalikan sisa yang tak muat.
  add(id, n = 1) {
    if (!id) return n;
    for (let i = 0; i < SLOTS && n > 0; i++) {
      if (this.ids[i] !== id || this.counts[i] >= MAX_STACK) continue;
      const put = Math.min(n, MAX_STACK - this.counts[i]);
      this.counts[i] += put; n -= put;
    }
    for (let i = 0; i < SLOTS && n > 0; i++) {
      if (this.counts[i] !== 0) continue;
      const put = Math.min(n, MAX_STACK);
      this.ids[i] = id; this.counts[i] = put; n -= put;
    }
    this.version++;
    return n;
  }

  // Bisa menampung minimal satu blok id? (slot sama yang belum penuh, atau slot kosong)
  canAdd(id) {
    if (!id) return false;
    for (let i = 0; i < SLOTS; i++) {
      if (this.counts[i] === 0 || (this.ids[i] === id && this.counts[i] < MAX_STACK)) return true;
    }
    return false;
  }

  // Mengisi slot i langsung (n <= 0 = kosongkan). Dipakai layar inventory.
  set(i, id, n) {
    if (i < 0 || i >= TOTAL) return;
    const c = Math.max(0, Math.min(MAX_STACK, n | 0));
    this.ids[i] = c > 0 ? id : 0;
    this.counts[i] = c;
    this.version++;
  }

  // Mengurangi n blok dari slot i (dipakai saat memasang blok). Mengembalikan true bila ada isinya.
  take(i, n = 1) {
    if (i < 0 || i >= TOTAL || this.counts[i] < n) return false;
    this.counts[i] -= n;
    this.version++;
    return true;
  }

  select(i) {
    if (i < 0 || i >= HOTBAR || i === this.selected) return;
    this.selected = i;
    this.version++;
  }

  selectedBlock() {
    return this.counts[this.selected] > 0 ? this.ids[this.selected] : 0;
  }

  // Blok di tangan kiri (0 = kosong)
  offhandBlock() {
    return this.offhandEnabled && this.counts[OFFHAND] > 0 ? this.ids[OFFHAND] : 0;
  }

  // Lepas isi tangan kiri ke inventory (hotbar dulu, lalu tas). Yang tak muat tetap di tangan kiri.
  unequipOffhand() {
    const id = this.ids[OFFHAND], n = this.counts[OFFHAND];
    if (n <= 0) return;
    const left = this.add(id, n);
    if (left !== n) this.set(OFFHAND, id, left);
  }

  // Tukar isi slot i (hotbar) dengan tangan kiri: yang di tangan kanan pindah ke offhand dan sebaliknya.
  // Dua-duanya kosong = tidak terjadi apa-apa. Mengembalikan true bila ada yang berpindah.
  swapOffhand(i = this.selected) {
    if (!this.offhandEnabled || i < 0 || i >= HOTBAR) return false;
    const id = this.ids[i], n = this.counts[i];
    const oid = this.ids[OFFHAND], on = this.counts[OFFHAND];
    if (n <= 0 && on <= 0) return false;
    this.set(i, oid, on);
    this.set(OFFHAND, id, n);
    return true;
  }
}
