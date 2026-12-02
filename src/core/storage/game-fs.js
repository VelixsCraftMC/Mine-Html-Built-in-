import { IdbBackend } from "./fs-idb.js";
import { NativeBackend } from "./fs-native.js";
import { FsaBackend } from "./fs-fsa.js";

const KEY = "minehtml.fs";          // backend pilihan pemain: "native" | "fsa" | "idb"
const DONE = "minehtml.fs.setup";   // ada isi = layar perizinan sudah pernah diselesaikan
const FOLDERS = ["mods", ".cache"]; // isi folder game: mods/  options.json  .cache/
const enc = new TextEncoder(), dec = new TextDecoder();
const CLASSES = { native: NativeBackend, fsa: FsaBackend, idb: IdbBackend };
const ORDER = ["native", "fsa", "idb"];

function clean(p) {
  const parts = String(p).split("/").filter(s => s && s !== ".");
  if (parts.some(s => s === ".." || s.includes("\\"))) throw new Error(`[GameFS] jalur tidak valid: ${p}`);
  return parts.join("/");
}

const get = k => { try { return localStorage.getItem(k); } catch (err) { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch (err) { /* hanya sesi ini */ } };

// Folder game di penyimpanan lokal: "/storage/emulated/0/minecraft_html/" (Android, cangkang Capacitor), folder pilihan pemain (desktop),
// atau folder virtual di browser. Semua kode game/mod memakai satu pintu ini; backend dipilih otomatis (lihat fs-*.js).
//   mods/ <berkas>.hm     options.json     .cache/
export const GameFS = {
  backend: null,

  // Backend yang didukung perangkat ini, urut prioritas
  supported() { return ORDER.filter(n => CLASSES[n].supported()); },

  // Pilih backend: yang tersimpan (bila masih didukung), selain itu yang terbaik. Mengembalikan namanya.
  init() {
    const list = this.supported(), saved = get(KEY);
    return this.use(list.includes(saved) ? saved : list[0]);
  },

  use(name) {
    if (!CLASSES[name] || !CLASSES[name].supported()) name = "idb";
    if (!this.backend || this.backend.name !== name) this.backend = new CLASSES[name]();
    put(KEY, name);
    return name;
  },

  get label() { return this.backend ? this.backend.label : ""; },
  setupDone() { return get(DONE) !== null; },
  markSetup() { put(DONE, "1"); },

  // Siap dipakai tanpa layar perizinan? (izin masih berlaku dan setup pernah selesai)
  async ready() { return this.setupDone() && !!this.backend && (await this.backend.check()); },

  // Minta izin (butuh ketukan pemain) lalu buat folder game. true bila berhasil.
  async setup() {
    if (!(await this.backend.request())) return false;
    for (const f of FOLDERS) await this.mkdir(f);
    this.markSetup();
    return true;
  },

  async mkdir(p) {
    p = clean(p);
    if (!(await this.backend.stat(p))) await this.backend.writeBytes(p + "/.keep", new Uint8Array(0));
  },

  exists: async p => !!(await GameFS.backend.stat(clean(p))),
  stat: async p => GameFS.backend.stat(clean(p)),
  list: async dir => (await GameFS.backend.list(clean(dir))).filter(e => e.name !== ".keep"),
  readBytes: async p => GameFS.backend.readBytes(clean(p)),
  writeBytes: async (p, u8) => GameFS.backend.writeBytes(clean(p), u8),
  remove: async p => GameFS.backend.remove(clean(p)),

  async readText(p) {
    const b = await this.readBytes(p);
    return b ? dec.decode(b) : null;
  },

  writeText(p, text) { return this.writeBytes(p, enc.encode(text)); },

  // JSON rusak/hilang = fallback (tidak pernah melempar error)
  async readJson(p, fallback = null) {
    try {
      const t = await this.readText(p);
      return t === null ? fallback : JSON.parse(t);
    } catch (err) { return fallback; }
  },

  writeJson(p, value) { return this.writeText(p, JSON.stringify(value, null, 2)); }
};
