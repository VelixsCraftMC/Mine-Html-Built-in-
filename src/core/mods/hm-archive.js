import { readZip } from "./zip-reader.js";
import { normalizeManifest } from "./hm-format.js";

const MIME = {
  png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml",
  ogg: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav", json: "application/json", js: "text/javascript",
  fsh: "text/plain", vsh: "text/plain", glsl: "text/plain", txt: "text/plain", ttf: "font/ttf", woff2: "font/woff2"
};
const ICONS = ["icon.png", "icon.webp", "icon.jpg", "icon.jpeg"];
const dec = new TextDecoder();
const mimeOf = path => MIME[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] || "application/octet-stream";

// Isi satu berkas .hm (arsip ZIP):
//   mf.json (manifest, wajib)   src/ (wajib: kode, titik masuk bawaan src/main.js)   assets/ (wajib: berkas aset, disalurkan ke game)
//   class/ library/ (opsional)  folder lain bebas dibuat mod                          icon.png | icon.webp | icon.jpg
export class HmPackage {
  constructor(zip, manifest, fileName) {
    this.zip = zip;
    this.manifest = manifest;
    this.fileName = fileName;
    this.urls = new Map();   // jalur -> blob: URL (sudah dibuat)
  }

  has(path) { return this.zip.files.has(path); }
  hasDir(path) { return this.zip.dirs.has(path.replace(/\/$/, "")); }
  bytes(path) { return this.zip.read(path); }
  async text(path) { return dec.decode(await this.bytes(path)); }
  async json(path) { return JSON.parse(await this.text(path)); }

  // Daftar berkas di bawah folder (mis. "assets/"), jalur lengkap
  list(prefix = "") {
    const out = [];
    for (const n of this.zip.files.keys()) if (n.startsWith(prefix)) out.push(n);
    return out;
  }

  // Buat blob: URL untuk satu berkas (dibuat sekali, disimpan). Setelah materialize() urlSync() tersedia tanpa menunggu.
  async url(path) {
    let u = this.urls.get(path);
    if (!u) this.urls.set(path, u = URL.createObjectURL(new Blob([await this.bytes(path)], { type: mimeOf(path) })));
    return u;
  }

  urlSync(path) { return this.urls.get(path) || null; }

  async materialize(prefix) {
    await Promise.all(this.list(prefix).map(p => this.url(p)));
  }

  dispose() {
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
  }
}

// bytes (ArrayBuffer/Uint8Array) berkas .hm -> HmPackage. Melempar Error berpesan jelas bila struktur tidak valid
// (pemuat menangkapnya: satu mod rusak tidak mematikan game).
export async function openHm(bytes, fileName = "mod.hm") {
  const zip = readZip(bytes);
  if (!zip.files.has("mf.json")) throw new Error("mf.json tidak ada di akar arsip");
  let raw;
  try { raw = JSON.parse(dec.decode(await zip.read("mf.json"))); } catch (err) { throw new Error("mf.json tidak valid: " + err.message); }
  const pack = new HmPackage(zip, null, fileName);
  const m = normalizeManifest(raw, { archive: true });
  if (!pack.hasDir("src")) throw new Error("folder src/ wajib ada");
  if (!pack.hasDir("assets")) throw new Error("folder assets/ wajib ada");
  if (m.entry && !pack.has(m.entry)) throw new Error(`entry tidak ditemukan: ${m.entry}`);
  if (!m.entry && pack.has("src/main.js")) m.entry = "src/main.js";
  const iconPath = m.iconPath && pack.has(m.iconPath) ? m.iconPath : ICONS.find(n => pack.has(n));
  if (iconPath) m.icon = await pack.url(iconPath);
  pack.manifest = m;
  return pack;
}
