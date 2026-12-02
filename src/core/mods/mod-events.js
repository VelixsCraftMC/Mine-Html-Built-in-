// Bus peristiwa kecil untuk mod. Pendengar yang melempar error dicatat lalu dilewati: satu mod rusak tidak mematikan yang lain.
// Peristiwa bawaan dari game: "mods:ready" (semua mod selesai dimuat), "tick" (tiap frame, dtMs), "screen:open" dan lainnya
// boleh ditambah mod sendiri lewat cargo.emit(nama, ...argumen).
export class ModEvents {
  constructor() {
    this.map = new Map();
  }

  // Mengembalikan fungsi pelepas (off)
  on(name, fn) {
    if (typeof fn !== "function") throw new Error(`[Events] pendengar "${name}" wajib fungsi`);
    let set = this.map.get(name);
    if (!set) this.map.set(name, set = new Set());
    set.add(fn);
    return () => this.off(name, fn);
  }

  off(name, fn) {
    const set = this.map.get(name);
    if (set) set.delete(fn);
  }

  emit(name, ...args) {
    const set = this.map.get(name);
    if (!set || !set.size) return;
    for (const fn of Array.from(set)) {   // salinan: pendengar boleh melepas dirinya saat dipanggil
      try { fn(...args); } catch (err) { console.error(`[Events] "${name}" gagal:`, err); }
    }
  }

  clear() {
    this.map.clear();
  }
}
