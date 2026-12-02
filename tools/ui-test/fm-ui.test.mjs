// Uji asap tampilan File Manager di Node (DOM tiruan): jendela terbuka, daftar tergambar, dialog + aksi bekerja, Esc menutup.
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok: " : "FAIL: ") + m); if (!c) fails++; };
class E {
  constructor(tag) { this.tag = tag; this.style = { cssText: "" }; this.children = []; this.parentNode = null; this.ls = {}; this.dataset = {}; this.value = ""; this._t = ""; this.clientWidth = 800; this.offsetWidth = 200; this.offsetHeight = 100; }
  set textContent(v) { this.children.forEach(c => { c.parentNode = null; }); this.children = []; this._t = String(v); }
  get textContent() { return this._t + this.children.map(c => c.textContent).join(""); }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach(c => this.appendChild(c)); }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(t, f) { (this.ls[t] ||= []).push(f); }
  removeEventListener(t, f) { const a = this.ls[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  fire(t, ev = {}) { const e = Object.assign({ target: this, preventDefault() {}, stopPropagation() {}, currentTarget: this, key: "", button: 0, clientX: 0, clientY: 0 }, ev); (this.ls[t] || []).slice().forEach(f => f(e)); }
  dispatchEvent(ev) { this.fire(ev.type); return true; }
  focus() {} blur() {} setSelectionRange() {} setPointerCapture() {} click() { this.fire("click"); }
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelector(sel) { const m = /^\[data-([a-z-]+)\]$/.exec(sel); const key = m && m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase()); return this.all().find(e => e.dataset[key] !== undefined) || null; }
}
const doc = new E("document"); doc.baseURI = "https://game.test/"; doc.body = new E("body"); doc.createElement = t => new E(t); doc.activeElement = null; doc.visibilityState = "visible";
const store = new Map();
Object.assign(globalThis, { document: doc, window: globalThis, innerWidth: 1000, innerHeight: 700, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) } });
globalThis.matchMedia = () => ({ matches: false });
globalThis.Event = class { constructor(t) { this.type = t; } };
globalThis.HTMLInputElement = globalThis.HTMLTextAreaElement = class {};
const winListeners = {}; globalThis.addEventListener = (t, f) => (winListeners[t] ||= []).push(f); globalThis.removeEventListener = () => {};
globalThis.performance = performance;

const files = new Map();
const mem = {
  name: "idb", label: "mem", async check() { return true; }, async request() { return true; },
  async stat(p) { if (!p) return { dir: true, size: 0, mtime: 0 }; if (files.has(p)) return { dir: false, size: files.get(p).length, mtime: 1 }; return [...files.keys()].some(k => k.startsWith(p + "/")) ? { dir: true, size: 0, mtime: 0 } : null; },
  async readBytes(p) { return files.has(p) ? files.get(p) : null; }, async writeBytes(p, u8) { files.set(p, new Uint8Array(u8)); },
  async remove(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + "/")) files.delete(k); },
  async list(d) { const pre = d ? d + "/" : "", m = new Map(); for (const k of files.keys()) if (k.startsWith(pre)) { const r = k.slice(pre.length), i = r.indexOf("/"); const n = i < 0 ? r : r.slice(0, i); m.set(n, { name: n, dir: i >= 0, size: i < 0 ? files.get(k).length : 0, mtime: 1 }); } return [...m.values()]; }
};
const root = new URL("../../", import.meta.url).pathname;
const { GameFS } = await import(root + "src/core/storage/game-fs.js"); GameFS.backend = mem;
const enc = s => new TextEncoder().encode(s);
files.set("mods/a.hm", enc("A")); files.set("mods/notes.json", enc("{\"a\":1}")); files.set("options.json", enc("{}"));
const { openFileManager, isFileManagerOpen } = await import(root + "src/features/filemanager/file-manager.js");
const { dialog } = await import(root + "src/features/filemanager/fm-dialog.js");
const wait = () => new Promise(r => setTimeout(r, 15));

let closed = 0, changed = [];
const fm = openFileManager({ path: "mods", onChange: p => changed.push(...p), onClose: () => closed++ });
await wait();
ok(isFileManagerOpen() && doc.body.children.includes(fm.win.root), "jendela terpasang di body");
ok(fm.model.cwd === "mods", "membuka folder awal mods");
const rows = () => fm.win.root.all().filter(e => e.dataset.name);
ok(rows().length === 2 && rows().some(r => r.dataset.name === "notes.json"), "daftar berkas tergambar (2 baris)");
ok(fm.win.root.textContent.includes("File Manager") && fm.win.root.textContent.includes("2 items"), "judul dan status bar");

// klik baris = pilih; hapus lewat dialog
const row = rows().find(r => r.dataset.name === "a.hm");
row.fire("pointerdown"); row.fire("pointerup", { pointerType: "mouse" });
ok(fm.model.sel.has("a.hm"), "klik memilih berkas");
const btn = t => fm.win.root.all().find(e => e.tag === "button" && e.title === t);
btn("Delete (Del)").fire("click"); await wait();
ok(!!dialog.active(fm.win), "dialog konfirmasi hapus tampil");
fm.win.root.all().find(e => e.tag === "button" && e.textContent === "Delete").fire("click"); await wait();
ok(!files.has("mods/a.hm") && changed.includes("mods/a.hm"), "hapus dijalankan + onChange");

// folder baru lewat prompt
fm.model.sel.clear();
btn("New folder / file").fire("click", { currentTarget: btn("New folder / file") });
const item = fm.win.root.all().find(e => e.textContent === "Folder" && e.children.length === 0);
const menuRow = fm.win.root.all().find(e => e.children.length === 2 && e.children[1].textContent === "Folder");
menuRow.fire("click"); await wait();
const input = dialog.active(fm.win).all().find(e => e.tag === "input");
input.value = "Baru"; input.fire("keydown", { key: "Enter" }); await wait();
ok(files.has("mods/Baru/.keep"), "folder baru dibuat lewat dialog");

// ganti nama inline (F2)
fm.model.sel = new Set(["notes.json"]); fm.model.emit();
fm.win.root.fire("keydown", { key: "F2", target: fm.win.root });
const rn = fm.win.root.all().find(e => e.tag === "input" && e.value === "notes.json");
ok(!!rn, "F2 membuka kotak ganti nama");
rn.value = "data.json"; rn.fire("keydown", { key: "Enter" }); await wait(); await wait();
ok(files.has("mods/data.json") && !files.has("mods/notes.json"), "ganti nama inline berhasil");

// editor teks
const entry = fm.model.view().find(e => e.name === "data.json");
await fm.model.refresh();
fm.model.sel = new Set(["data.json"]); fm.win.root.fire("keydown", { key: "Enter", target: fm.win.root }); await wait();
const ta = fm.win.root.all().find(e => e.tag === "textarea");
ok(!!ta && ta.value === '{"a":1}' && fm.win.viewer, "Enter membuka editor dengan isi berkas");
ta.value = '{"a":2}'; ta.fire("input"); await fm.win.viewer.save(); await wait();
ok(new TextDecoder().decode(files.get("mods/data.json")) === '{"a":2}', "Save menulis ke berkas");
fm.win.root.fire("keydown", { key: "Escape", target: ta }); await wait();
ok(!fm.win.viewer, "Esc menutup editor");

// Esc menutup jendela
fm.win.root.fire("keydown", { key: "Escape", target: fm.win.root }); await wait();
ok(closed === 1 && !isFileManagerOpen() && !doc.body.children.includes(fm.win.root), "Esc menutup jendela + onClose");
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
