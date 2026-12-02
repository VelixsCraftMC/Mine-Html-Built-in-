import { ACTIONS } from "./key-actions.js";
import { parse, matches, validCombo, labelAll } from "./combo.js";

const KEY = "minehtml.keys";
const MAX_COMBOS = 4;

// Peta aksi -> kombinasi tombol (ctx.keybinds). Hanya pilihan yang berbeda dari bawaan disimpan di localStorage.
// find() dipakai DesktopInput; set/reset dipakai layar Keyboard & Mouse. capturing = true saat layar menunggu tombol baru
// (input game dihentikan supaya tombol itu tidak ikut menjalankan aksi).
export class KeyBinds {
  constructor(actions = ACTIONS) {
    this.actions = actions;
    this.map = new Map();
    this.capturing = false;
    this.flat = [];
    for (const a of actions) this.map.set(a.id, a.def.slice());
    this.load();
    this.rebuild();
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || typeof raw !== "object") return;
      for (const a of this.actions) {
        const v = raw[a.id];
        if (Array.isArray(v) && v.length <= MAX_COMBOS && v.every(validCombo)) this.map.set(a.id, v.slice());
      }
    } catch (err) { /* abaikan: pakai bawaan */ }
  }

  save() {
    const out = {};
    for (const a of this.actions) if (!this.isDefault(a.id)) out[a.id] = this.map.get(a.id);
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (err) { /* hanya berlaku sesi ini */ }
  }

  // Urutan: kombinasi dengan modifier terbanyak dicoba dulu (Alt+Q mengalahkan Q)
  rebuild() {
    this.flat = [];
    for (const a of this.actions) for (const c of this.map.get(a.id)) this.flat.push({ a, p: parse(c) });
    this.flat.sort((x, y) => y.p.mods.length - x.p.mods.length);
  }

  get(id) { return this.map.get(id) || []; }

  // Nama tombol aksi untuk teks di layar (mis. "F3"); tanpa tombol = "None"
  text(id) { return labelAll(this.get(id)); }

  set(id, list) {
    this.map.set(id, list.filter(validCombo).slice(0, MAX_COMBOS));
    this.save();
    this.rebuild();
  }

  reset(id) {
    const a = this.actions.find(x => x.id === id);
    if (a) this.set(id, a.def);
  }

  resetAll() {
    for (const a of this.actions) this.map.set(a.id, a.def.slice());
    this.save();
    this.rebuild();
  }

  isDefault(id) {
    const a = this.actions.find(x => x.id === id), cur = this.get(id);
    return !!a && a.def.length === cur.length && a.def.every((c, i) => c === cur[i]);
  }

  // Aksi lain yang memakai kombinasi yang persis sama (untuk tanda peringatan di layar)
  clashes(id) {
    const mine = this.get(id), out = [];
    for (const a of this.actions) if (a.id !== id && this.get(a.id).some(c => mine.includes(c))) out.push(a.id);
    return out;
  }

  // code + modifier yang ditahan -> aksi (atau null)
  find(code, held) {
    for (const f of this.flat) if (matches(f.p, code, held)) return f.a;
    return null;
  }
}
