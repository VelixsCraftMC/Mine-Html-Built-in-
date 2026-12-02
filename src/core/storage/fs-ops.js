import { GameFS } from "./game-fs.js";

// Operasi berkas tingkat tinggi di atas GameFS (dipakai File Manager): salin / pindah / hapus rekursif, nama unik, ukuran folder.
export const join = (dir, name) => (dir ? dir + "/" + name : name);
export const baseName = p => p.slice(p.lastIndexOf("/") + 1);
export const parentOf = p => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

export async function walk(path) {   // semua berkas di bawah folder (jalur lengkap)
  const out = [];
  for (const e of await GameFS.list(path)) {
    const p = join(path, e.name);
    if (e.dir) out.push(...(await walk(p))); else out.push(p);
  }
  return out;
}

export async function folderSize(path) {
  let n = 0;
  for (const p of await walk(path)) n += ((await GameFS.backend.stat(p)) || {}).size || 0;
  return n;
}

// Salin berkas/folder. Mengembalikan jalur tujuan. Folder tidak boleh disalin ke dalam dirinya sendiri.
export async function copyPath(from, to) {
  if (to === from || to.startsWith(from + "/")) throw new Error("Can't copy a folder into itself");
  const st = await GameFS.backend.stat(from);
  if (!st) throw new Error("Not found: " + from);
  if (!st.dir) { await GameFS.writeBytes(to, await GameFS.readBytes(from)); return to; }
  await GameFS.mkdir(to);
  for (const e of await GameFS.list(from)) await copyPath(join(from, e.name), join(to, e.name));
  return to;
}

export async function movePath(from, to) {
  if (from === to) return to;
  await copyPath(from, to);
  await GameFS.remove(from);
  return to;
}

// "name (2).ext" bila nama sudah dipakai di folder tujuan
export async function uniqueName(dir, name) {
  if (!(await GameFS.exists(join(dir, name)))) return name;
  const dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 2; i < 1000; i++) if (!(await GameFS.exists(join(dir, `${stem} (${i})${ext}`)))) return `${stem} (${i})${ext}`;
  return `${stem} (${Date.now()})${ext}`;
}

export const validName = n => !!n && n.length <= 120 && !/[\\/:*?"<>|\u0000-\u001f]/.test(n) && n !== "." && n !== "..";
