import { GameFS } from "../../core/storage/game-fs.js";
import { join, baseName, parentOf, copyPath, movePath, uniqueName, validName } from "../../core/storage/fs-ops.js";
import { typeLabel } from "./fm-style.js";

const text = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const CACHE = ".cache";

// Keadaan File Manager (tanpa DOM): folder aktif, isi, pilihan, clipboard (salin/potong), urutan, riwayat, dan semua operasi berkas.
// Operasi melempar Error berpesan jelas; tampilan menangkapnya dan menampilkan dialog. onChange(daftar jalur) dipanggil setelah berkas berubah.
export class FmModel {
  constructor({ start = "", onChange = null } = {}) {
    this.cwd = start;
    this.all = [];
    this.sel = new Set();       // nama item terpilih di folder aktif
    this.clip = null;           // { cut, paths }
    this.filter = "";
    this.sort = { key: "name", dir: 1 };
    this.hist = [start];
    this.pos = 0;
    this.subs = new Set();
    this.onChange = onChange;
  }

  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { for (const f of Array.from(this.subs)) f(); }
  path(name) { return join(this.cwd, name); }
  get canBack() { return this.pos > 0; }
  get canFwd() { return this.pos < this.hist.length - 1; }
  get canPaste() { return !!this.clip && this.clip.paths.length > 0; }

  // Isi folder aktif: pencarian + urutan (folder selalu di atas)
  view() {
    const f = this.filter.trim().toLowerCase(), k = this.sort.key, d = this.sort.dir;
    const val = e => (k === "size" ? e.size : k === "mtime" ? e.mtime : k === "type" ? typeLabel(e) : e.name);
    return this.all.filter(e => !f || e.name.toLowerCase().includes(f)).sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      const x = val(a), y = val(b);
      const c = typeof x === "number" ? x - y : text.compare(String(x), String(y));
      return (c || text.compare(a.name, b.name)) * d;
    });
  }

  selected() { return this.all.filter(e => this.sel.has(e.name)); }

  setSort(key) {
    this.sort = this.sort.key === key ? { key, dir: -this.sort.dir } : { key, dir: 1 };
    this.emit();
  }

  async refresh() {
    try { this.all = await GameFS.list(this.cwd); } catch (err) { this.all = []; }
    const names = new Set(this.all.map(e => e.name));
    for (const n of Array.from(this.sel)) if (!names.has(n)) this.sel.delete(n);
    this.emit();
  }

  async go(path, push = true) {
    path = path.split("/").filter(Boolean).join("/");
    if (path && !((await GameFS.stat(path)) || {}).dir) path = "";
    if (push) { this.hist = this.hist.slice(0, this.pos + 1).concat(path); this.pos = this.hist.length - 1; }
    this.cwd = path;
    this.sel.clear();
    this.filter = "";
    await this.refresh();
  }

  up() { return this.cwd ? this.go(parentOf(this.cwd)) : null; }
  back() { if (this.canBack) { this.pos--; return this.go(this.hist[this.pos], false); } return null; }
  fwd() { if (this.canFwd) { this.pos++; return this.go(this.hist[this.pos], false); } return null; }

  touched(paths) { if (this.onChange) this.onChange(paths); }

  checkName(name) {
    if (!validName(name)) throw new Error('A name can\'t be empty or contain  \\ / : * ? " < > |');
    if (this.all.some(e => e.name.toLowerCase() === name.toLowerCase())) throw new Error(`"${name}" already exists here.`);
  }

  async newFolder(name) {
    this.checkName(name);
    await GameFS.mkdir(this.path(name));
    this.touched([this.path(name)]);
    await this.refresh();
    this.sel = new Set([name]);
    this.emit();
  }

  async newFile(name) {
    this.checkName(name);
    await GameFS.writeBytes(this.path(name), new Uint8Array(0));
    this.touched([this.path(name)]);
    await this.refresh();
    this.sel = new Set([name]);
    this.emit();
  }

  async rename(old, name) {
    if (name === old) return;
    this.checkName(name);
    await movePath(this.path(old), this.path(name));
    this.touched([this.path(old), this.path(name)]);
    await this.refresh();
    this.sel = new Set([name]);
    this.emit();
  }

  async remove(names) {
    for (const n of names) await GameFS.remove(this.path(n));
    this.touched(names.map(n => this.path(n)));
    await this.refresh();
  }

  copy(names) { this.clip = { cut: false, paths: names.map(n => this.path(n)) }; this.emit(); }
  cut(names) { this.clip = { cut: true, paths: names.map(n => this.path(n)) }; this.emit(); }

  async paste() {
    if (!this.canPaste) return;
    const { cut, paths } = this.clip, done = [];
    for (const from of paths) {
      if (cut && parentOf(from) === this.cwd) continue;
      if (!(await GameFS.exists(from))) continue;
      const to = join(this.cwd, await uniqueName(this.cwd, baseName(from)));
      if (cut) await movePath(from, to); else await copyPath(from, to);
      done.push(from, to);
    }
    if (cut) this.clip = null;
    this.touched(done);
    await this.refresh();
  }

  async importFiles(files) {
    const done = [];
    for (const f of files) {
      const name = await uniqueName(this.cwd, validName(f.name) ? f.name : "file_" + Date.now());
      await GameFS.writeBytes(this.path(name), new Uint8Array(await f.arrayBuffer()));
      done.push(this.path(name));
    }
    this.touched(done);
    await this.refresh();
    return done.length;
  }

  // Kosongkan .cache/ (folder itu tetap ada). Mengembalikan jumlah item yang dihapus.
  async clearCache() {
    const items = await GameFS.list(CACHE);
    for (const e of items) await GameFS.remove(join(CACHE, e.name));
    if (items.length) this.touched(items.map(e => join(CACHE, e.name)));
    await this.refresh();
    return items.length;
  }
}
