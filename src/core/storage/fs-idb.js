// Backend penyimpanan "browser": folder game virtual di IndexedDB (cadangan bila tidak ada akses penyimpanan lokal).
// Antarmuka backend (dipakai game-fs.js): name, label, check(), request(), stat(p), readBytes(p), writeBytes(p, u8),
// remove(p), list(dir) -> [{ name, dir }]. Jalur relatif terhadap folder game, tanpa awalan "/".
const DB = "minehtml-fs";
let dbp = null;

export function openDb() {
  if (!dbp) {
    dbp = new Promise((ok, fail) => {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore("files"); rq.result.createObjectStore("meta"); };
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => fail(rq.error);
    });
  }
  return dbp;
}

const wrap = rq => new Promise((ok, fail) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => fail(rq.error); });
const store = async (name, mode) => (await openDb()).transaction(name, mode).objectStore(name);

export const meta = {
  get: async key => wrap((await store("meta", "readonly")).get(key)),
  set: async (key, v) => wrap((await store("meta", "readwrite")).put(v, key)),
  del: async key => wrap((await store("meta", "readwrite")).delete(key))
};

const bytesOf = v => (v && v.b ? new Uint8Array(v.b) : v ? new Uint8Array(v) : null);   // nilai lama (ArrayBuffer polos) tetap terbaca
const rangeOf = p => IDBKeyRange.bound(p + "/", p + "/\uffff");

export class IdbBackend {
  constructor() {
    this.name = "idb";
    this.label = "Browser storage (virtual folder minecraft_html/)";
    this.writable = true;
  }

  static supported() { return typeof indexedDB !== "undefined"; }
  async check() { return true; }
  async request() { return true; }

  async readBytes(p) { return bytesOf(await wrap((await store("files", "readonly")).get(p))); }

  async writeBytes(p, u8) {
    await wrap((await store("files", "readwrite")).put({ b: u8.slice().buffer, t: Date.now() }, p));
  }

  async remove(p) {
    const s = await store("files", "readwrite");
    await wrap(s.delete(p));
    await wrap(s.delete(rangeOf(p)));
  }

  async stat(p) {
    const s = await store("files", "readonly"), v = await wrap(s.get(p));
    if (v) return { dir: false, size: bytesOf(v).length, mtime: v.t || 0 };
    return (await wrap(s.getAllKeys(rangeOf(p), 1))).length ? { dir: true, size: 0, mtime: 0 } : null;
  }

  // [{ name, dir, size, mtime }] isi langsung satu folder (folder = awalan kunci; ukuran folder 0)
  async list(dir) {
    const pre = dir ? dir + "/" : "", seen = new Map(), s = await store("files", "readonly");
    const keys = await wrap(s.getAllKeys(dir ? rangeOf(dir) : undefined));
    const vals = await wrap(s.getAll(dir ? rangeOf(dir) : undefined));
    keys.forEach((k, i) => {
      const rest = k.slice(pre.length), j = rest.indexOf("/");
      if (j >= 0) { if (!seen.has(rest.slice(0, j))) seen.set(rest.slice(0, j), { name: rest.slice(0, j), dir: true, size: 0, mtime: 0 }); return; }
      seen.set(rest, { name: rest, dir: false, size: bytesOf(vals[i]).length, mtime: (vals[i] && vals[i].t) || 0 });
    });
    return Array.from(seen.values());
  }
}
