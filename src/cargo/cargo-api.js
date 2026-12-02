import { KINDS, APPLY, REVERT } from "./cargo-kinds.js";
import { Registry } from "../core/registry/registry.js";
import { createAssets, importOwn, createData } from "./cargo-assets.js";
import { patch } from "./cargo-patch.js";
import { ModEvents } from "../core/mods/mod-events.js";
import { Placeholders } from "../features/placeholders/placeholder-registry.js";
import { BlockTypes } from "../features/blocks/block-types.js";
import { registerDeathMessage } from "../features/death/death-messages.js";

export const CARGO_VERSION = "2.0.0";

// CargoApi = pintu masuk mod native (setara Fabric API). Mod TIDAK dibatasi sandbox: cargo.ctx adalah konteks game yang sama
// dengan yang dipakai kode bawaan (options, player, world, screens, camera, inventory, chat, ...), jadi mod bisa mengubah semua struktur game.
// Semua yang didaftarkan lewat objek ini dicatat, sehingga cargo.dispose() (mod dilepas) mengembalikan game seperti semula.
export class CargoHost {
  constructor(ctx) {
    this.ctx = ctx;
    this.events = new ModEvents();
    this.apis = new Map();
    this.kinds = Object.assign({}, KINDS);   // jenis isi game: bawaan + yang dibuat mod (cargo.defineKind)
    this.apply = Object.assign({}, APPLY);
    this.revert = Object.assign({}, REVERT);
    this.services = new Map();               // library antar-mod: cargo.provide / cargo.use
  }

  // CargoApi milik satu mod (dibuat sekali)
  api(mod) {
    let a = this.apis.get(mod.id);
    if (!a) this.apis.set(mod.id, a = new CargoApi(this, mod));
    return a;
  }

  // Lepas satu mod: panggil onUnload bila ada, batalkan semua pendaftarannya
  unload(id) {
    const a = this.apis.get(id);
    if (!a) return false;
    a.dispose();
    this.apis.delete(id);
    return true;
  }

  dispose() {
    for (const id of Array.from(this.apis.keys())) this.unload(id);
    this.events.clear();
    this.services.clear();
    this.ctx = null;
  }
}

export class CargoApi {
  constructor(host, mod) {
    this.host = host;
    this.mod = mod;
    this.version = CARGO_VERSION;
    this.undo = [];   // pembatal, dijalankan terbalik oleh dispose()
    this.pack = mod.pack || null;                      // HmPackage (arsip .hm milik mod) atau null untuk mod bawaan
    this.assets = createAssets(this.pack, mod.id);     // baca berkas di dalam arsip sendiri
    this.data = createData(mod.id);                    // folder data mod di minecraft_html/data/<id>/
  }

  get ctx() { return this.host.ctx; }            // konteks game penuh (native)
  get blocks() { return BlockTypes; }            // blok: assets/blockstate -> BlockTypes
  get registries() { return this.host.kinds; }   // semua registry: bawaan (screen, layer, control, command, tab, postfx, mod) + buatan mod
  get placeholders() { return Placeholders; }

  registry(kind) {
    const r = this.host.kinds[kind];
    if (!r) throw new Error(`[CargoApi] jenis tidak dikenal: "${kind}" (${Object.keys(this.host.kinds).join(", ")})`);
    return r;
  }

  // Jenis isi baru buatan mod (struktur sendiri): registry baru yang bisa diisi mod lain lewat cargo.register(nama, def).
  //   cargo.defineKind("spell", { validate?, apply?(ctx, def), revert?(ctx, id) }) -> Registry
  // Dilepas bersama mod; nama bawaan tidak bisa ditimpa.
  defineKind(kind, opts = {}) {
    const h = this.host;
    if (h.kinds[kind]) throw new Error(`[CargoApi] jenis "${kind}" sudah ada`);
    const reg = new Registry(kind, opts.validate || null);
    h.kinds[kind] = reg;
    if (opts.apply) h.apply[kind] = opts.apply;
    if (opts.revert) h.revert[kind] = opts.revert;
    this.undo.push(() => { delete h.kinds[kind]; delete h.apply[kind]; delete h.revert[kind]; });
    return reg;
  }

  // Library antar-mod: cargo.provide("nama", api) mendaftarkan layanan; mod lain memakainya dengan cargo.use("nama") setelah mod ini dimuat (depends).
  provide(name, api) {
    const h = this.host;
    if (h.services.has(name)) throw new Error(`[CargoApi] layanan "${name}" sudah disediakan`);
    h.services.set(name, api);
    this.undo.push(() => h.services.delete(name));
    return api;
  }

  use(name) {
    if (!this.host.services.has(name)) throw new Error(`[CargoApi] layanan "${name}" tidak ada (mod penyedia belum dimuat?)`);
    return this.host.services.get(name);
  }

  // Impor malas modul milik mod sendiri (jalur di dalam arsip), mis. await cargo.import("library/util.js")
  import(path) { return importOwn(this.pack, this.mod.id, path); }

  // Daftarkan isi game. Id yang sama menimpa bawaan; dipulihkan saat mod dilepas. Mengembalikan true bila diterima.
  register(kind, def) {
    const reg = this.registry(kind), prev = reg.get(def && def.id);
    const copy = Object.assign({}, def, { mod: this.mod.id });
    if (!reg.register(copy)) return false;
    const apply = this.host.apply[kind], revert = this.host.revert[kind];
    try { if (apply) apply(this.ctx, copy); } catch (err) { console.error(`[${this.mod.id}] gagal memasang ${kind} "${copy.id}":`, err); }
    this.undo.push(() => {
      if (revert) revert(this.ctx, copy.id);
      if (prev) reg.register(prev); else reg.unregister(copy.id);
      if (prev && apply) apply(this.ctx, prev);
    });
    return true;
  }

  registerAll(kind, defs) {
    let ok = true;
    for (let i = 0; i < defs.length; i++) ok = this.register(kind, defs[i]) && ok;
    return ok;
  }

  unregister(kind, id) {
    if (this.host.revert[kind]) this.host.revert[kind](this.ctx, id);
    return this.registry(kind).unregister(id);
  }

  // Placeholder baru: cargo.placeholder("mymod:nama", (ctx, arg) => "nilai")
  placeholder(id, handler) {
    const ok = Placeholders.register(id, handler);
    if (ok) this.undo.push(() => Placeholders.unregister(id));
    return ok;
  }

  // Penyebab kematian baru: cargo.deathMessage("kunci", "%s was ...") lalu ctx.death.kill("kunci")
  deathMessage(key, text) {
    const undo = registerDeathMessage(key, text);
    this.undo.push(undo);
    return undo;
  }

  // Tambal metode game (mixin): lihat cargo-patch.js. Otomatis dipulihkan saat mod dilepas.
  patch(target, name, wrapper) {
    const restore = patch(target, name, wrapper);
    this.undo.push(restore);
    return restore;
  }

  on(event, fn) {
    const off = this.host.events.on(event, fn);
    this.undo.push(off);
    return off;
  }

  emit(event, ...args) { this.host.events.emit(event, ...args); }

  // Simpanan kecil per mod (localStorage; gagal = diam). get mengembalikan fallback bila belum ada/rusak.
  store(key, value) {
    try { localStorage.setItem(`mod.${this.mod.id}.${key}`, JSON.stringify(value)); return true; } catch (err) { return false; }
  }

  load(key, fallback = null) {
    try {
      const v = localStorage.getItem(`mod.${this.mod.id}.${key}`);
      return v === null ? fallback : JSON.parse(v);
    } catch (err) { return fallback; }
  }

  chat(text, color = "yellow") { if (this.ctx && this.ctx.chat) this.ctx.chat.system(text, color); }
  log(...args) { console.log(`[${this.mod.id}]`, ...args); }

  dispose() {
    while (this.undo.length) {
      try { this.undo.pop()(); } catch (err) { console.error(`[${this.mod.id}] pembatalan gagal:`, err); }
    }
  }
}
