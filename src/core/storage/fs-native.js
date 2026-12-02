// Backend penyimpanan lokal Android: /storage/emulated/0/minecraft_html/ lewat plugin Capacitor Filesystem
// (Directory.ExternalStorage). Dipakai bila game berjalan di cangkang Capacitor; di peramban biasa backend ini tidak tersedia.
// Android 11+ butuh izin "akses semua berkas" (MANAGE_EXTERNAL_STORAGE) pada cangkang aplikasinya agar folder di akar penyimpanan bisa ditulis.
const ROOT = "minecraft_html";
const DIRECTORY = "EXTERNAL_STORAGE";

const plugin = () => (typeof window !== "undefined" && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem) || null;

function toBase64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64) {
  const s = atob(b64), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

const granted = r => !!r && Object.values(r).some(v => v === "granted");

export class NativeBackend {
  constructor() {
    this.name = "native";
    this.label = "/storage/emulated/0/minecraft_html/";
    this.writable = true;
  }

  static supported() { return !!plugin(); }
  at(p) { return { path: p ? `${ROOT}/${p}` : ROOT, directory: DIRECTORY }; }

  async check() {
    try {
      const fs = plugin();
      if (!granted(await fs.checkPermissions())) return false;
      await fs.mkdir(Object.assign(this.at(""), { recursive: true })).catch(() => {});
      await fs.readdir(this.at(""));
      return true;
    } catch (err) { return false; }
  }

  async request() {
    try {
      if (!granted(await plugin().requestPermissions())) return false;
      return await this.check();
    } catch (err) { return false; }
  }

  async stat(p) {
    try {
      const s = await plugin().stat(this.at(p));
      return { dir: s.type === "directory", size: s.size || 0, mtime: Number(s.mtime) || 0 };
    } catch (err) { return null; }
  }

  async readBytes(p) {
    try {
      const r = await plugin().readFile(this.at(p));
      return fromBase64(typeof r.data === "string" ? r.data : "");
    } catch (err) { return null; }
  }

  async writeBytes(p, u8) {
    await plugin().writeFile(Object.assign(this.at(p), { data: toBase64(u8), recursive: true }));
  }

  async remove(p) {
    const st = await this.stat(p);
    if (!st) return;
    if (st.dir) await plugin().rmdir(Object.assign(this.at(p), { recursive: true }));
    else await plugin().deleteFile(this.at(p));
  }

  async list(dir) {
    try {
      const r = await plugin().readdir(this.at(dir));
      return (r.files || []).map(f => ({ name: f.name, dir: f.type === "directory", size: f.size || 0, mtime: Number(f.mtime) || 0 }));
    } catch (err) { return []; }
  }
}
