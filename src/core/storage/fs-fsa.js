import { meta } from "./fs-idb.js";

// Backend penyimpanan komputer: File System Access API (Chrome/Edge desktop). Pemain memilih folder induk satu kali; game membuat
// subfolder "minecraft_html" di dalamnya. Handle disimpan di IndexedDB, jadi pilihan diingat (izin ditanya ulang lewat ketukan).
const ROOT = "minecraft_html";

export class FsaBackend {
  constructor() {
    this.name = "fsa";
    this.label = "Folder pilihan/minecraft_html/";
    this.writable = true;
    this.root = null;
  }

  static supported() { return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function"; }

  async load() {
    if (this.root) return this.root;
    try { this.root = (await meta.get("fsa-root")) || null; } catch (err) { this.root = null; }
    return this.root;
  }

  async check() {
    const h = await this.load();
    try { return !!h && (await h.queryPermission({ mode: "readwrite" })) === "granted"; } catch (err) { return false; }
  }

  async request() {
    try {
      let h = await this.load();
      if (!h || (await h.requestPermission({ mode: "readwrite" })) !== "granted") {
        const parent = await window.showDirectoryPicker({ mode: "readwrite", id: "minehtml" });
        h = await parent.getDirectoryHandle(ROOT, { create: true });
        await meta.set("fsa-root", h);
        this.root = h;
      }
      return (await h.queryPermission({ mode: "readwrite" })) === "granted";
    } catch (err) { return false; }
  }

  async dirOf(p, create) {
    let d = this.root;
    for (const part of p.split("/").filter(Boolean)) d = await d.getDirectoryHandle(part, { create });
    return d;
  }

  async split(p, create) {
    const i = p.lastIndexOf("/");
    return { dir: await this.dirOf(i < 0 ? "" : p.slice(0, i), create), name: p.slice(i + 1) };
  }

  async stat(p) {
    if (!p) return { dir: true, size: 0, mtime: 0 };
    try {
      const { dir, name } = await this.split(p, false);
      try { const f = await (await dir.getFileHandle(name)).getFile(); return { dir: false, size: f.size, mtime: f.lastModified }; } catch (err) { await dir.getDirectoryHandle(name); return { dir: true, size: 0, mtime: 0 }; }
    } catch (err) { return null; }
  }

  async readBytes(p) {
    try {
      const { dir, name } = await this.split(p, false);
      return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
    } catch (err) { return null; }
  }

  async writeBytes(p, u8) {
    const { dir, name } = await this.split(p, true), w = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await w.write(u8);
    await w.close();
  }

  async remove(p) {
    try {
      const { dir, name } = await this.split(p, false);
      await dir.removeEntry(name, { recursive: true });
    } catch (err) { /* sudah tidak ada */ }
  }

  async list(dirPath) {
    const out = [];
    try {
      const d = await this.dirOf(dirPath, false);
      for await (const [name, h] of d.entries()) {
        if (h.kind === "directory") { out.push({ name, dir: true, size: 0, mtime: 0 }); continue; }
        const f = await h.getFile();
        out.push({ name, dir: false, size: f.size, mtime: f.lastModified });
      }
    } catch (err) { /* folder belum ada */ }
    return out;
  }
}
