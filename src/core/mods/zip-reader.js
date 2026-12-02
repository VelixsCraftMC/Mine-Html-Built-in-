// Pembaca ZIP minimal untuk berkas .hm (ZIP biasa berganti nama). Mendukung metode simpan (0) dan deflate (8, lewat DecompressionStream);
// tanpa enkripsi dan tanpa ZIP64. Dijaga dari berkas jahat: jalur ".." / absolut ditolak, ukuran hasil ekstrak dibatasi (anti zip-bomb).
export const LIMITS = Object.freeze({ entries: 20000, file: 64 << 20, total: 256 << 20 });
const dec = new TextDecoder();

export function cleanPath(name) {
  const parts = String(name).replace(/\\/g, "/").split("/");
  const out = [];
  for (const s of parts) {
    if (s === "" || s === ".") continue;
    if (s === "..") throw new Error(`jalur berbahaya di dalam arsip: ${name}`);
    out.push(s);
  }
  return out.join("/");
}

async function inflateRaw(u8, size) {
  if (typeof DecompressionStream === "undefined") throw new Error("peramban ini belum mendukung DecompressionStream (butuh Chrome 80+ / Safari 16.4+)");
  const reader = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const out = new Uint8Array(size);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > size) { reader.cancel().catch(() => {}); throw new Error("ukuran hasil ekstrak melebihi yang dinyatakan arsip"); }
    out.set(value, n);
    n += value.length;
  }
  if (n !== size) throw new Error("ukuran hasil ekstrak tidak cocok");
  return out;
}

// u8 = isi berkas .hm. Mengembalikan { files: Map<jalur, entri>, dirs: Set<jalur folder>, read(jalur) -> Promise<Uint8Array> }.
export function readZip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("bukan berkas ZIP (.hm harus berupa arsip zip)");
  const count = dv.getUint16(eocd + 10, true), cdSize = dv.getUint32(eocd + 12, true);
  let p = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || p === 0xffffffff || cdSize === 0xffffffff) throw new Error("ZIP64 tidak didukung");
  if (count > LIMITS.entries) throw new Error("terlalu banyak berkas di dalam arsip");
  const files = new Map(), dirs = new Set();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error("direktori ZIP rusak");
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), size = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const raw = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    const name = cleanPath(raw);
    if (!name || name.startsWith("__MACOSX/")) continue;
    if (raw.endsWith("/")) { dirs.add(name); continue; }
    if (flags & 1) throw new Error(`berkas terenkripsi tidak didukung: ${name}`);
    if (method !== 0 && method !== 8) throw new Error(`metode kompresi ${method} tidak didukung: ${name}`);
    if (size > LIMITS.file) throw new Error(`berkas terlalu besar: ${name}`);
    total += size;
    if (total > LIMITS.total) throw new Error("isi arsip terlalu besar");
    files.set(name, { name, method, csize, size, off });
  }
  for (const n of files.keys()) { const parts = n.split("/"); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/")); }
  const read = async path => {
    const e = files.get(path);
    if (!e) throw new Error(`berkas tidak ada di arsip: ${path}`);
    if (dv.getUint32(e.off, true) !== 0x04034b50) throw new Error(`header lokal rusak: ${path}`);
    const start = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
    if (start + e.csize > u8.length) throw new Error(`data terpotong: ${path}`);
    const data = u8.subarray(start, start + e.csize);
    return e.method === 0 ? data.slice() : inflateRaw(data, e.size);
  };
  return { files, dirs, read };
}
