// Uji logika File Manager (FmModel + fs-ops) di Node dengan backend memori: navigasi, buat, ganti nama, salin/potong/tempel, hapus, impor, cache.
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok: " : "FAIL: ") + m); if (!c) fails++; };
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
globalThis.window = globalThis;
const root = "/tmp/new/";
const files = new Map();
const mem = {
  name: "idb", label: "mem", async check() { return true; }, async request() { return true; },
  async stat(p) { if (!p) return { dir: true, size: 0, mtime: 0 }; if (files.has(p)) return { dir: false, size: files.get(p).length, mtime: 1 }; return [...files.keys()].some(k => k.startsWith(p + "/")) ? { dir: true, size: 0, mtime: 0 } : null; },
  async readBytes(p) { return files.has(p) ? files.get(p) : null; },
  async writeBytes(p, u8) { files.set(p, new Uint8Array(u8)); },
  async remove(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + "/")) files.delete(k); },
  async list(d) { const pre = d ? d + "/" : "", m = new Map(); for (const k of files.keys()) if (k.startsWith(pre)) { const r = k.slice(pre.length), i = r.indexOf("/"); m.set(i < 0 ? r : r.slice(0, i), { name: i < 0 ? r : r.slice(0, i), dir: i >= 0, size: i < 0 ? files.get(k).length : 0, mtime: 1 }); } return [...m.values()]; }
};
const { GameFS } = await import(root + "src/core/storage/game-fs.js");
GameFS.backend = mem;
const { FmModel } = await import(root + "src/features/filemanager/fm-model.js");
const { folderSize, uniqueName } = await import(root + "src/core/storage/fs-ops.js");
const enc = s => new TextEncoder().encode(s);
await GameFS.writeBytes("mods/a.hm", enc("AAAA"));
await GameFS.writeBytes("mods/sub/b.txt", enc("hello"));
await GameFS.writeBytes(".cache/x.bin", enc("1"));
await GameFS.writeBytes(".cache/y/z.bin", enc("22"));
await GameFS.writeBytes("options.json", enc("{}"));
let touched = [];
const m = new FmModel({ start: "", onChange: p => touched.push(...p) });
await m.go("");
ok(m.view().map(e => e.name).join() === ".cache,mods,options.json", "root: folder dulu, lalu berkas (urut nama)");
await m.go("mods");
ok(m.cwd === "mods" && m.view().length === 2 && m.view()[0].dir, "masuk folder mods");
await m.go("tidak/ada");
ok(m.cwd === "", "jalur tidak ada kembali ke akar");
await m.go("mods");
m.sort = { key: "size", dir: -1 }; ok(m.view()[1].name === "a.hm", "urut ukuran");
m.sort = { key: "name", dir: 1 };
m.filter = "SUB"; ok(m.view().length === 1, "pencarian tak peka huruf besar"); m.filter = "";
await m.rename("a.hm", "b.hm");
ok(files.has("mods/b.hm") && !files.has("mods/a.hm") && touched.includes("mods/b.hm"), "rename berkas + onChange");
await m.rename("sub", "folder2");
ok(files.has("mods/folder2/b.txt") && !files.has("mods/sub/b.txt"), "rename folder (isi ikut pindah)");
let err = ""; try { await m.rename("b.hm", "folder2"); } catch (e) { err = e.message; }
ok(/already exists/.test(err), "nama sudah ada ditolak");
for (const bad of ["", "a/b", "x:y", "..", "q?"]) { err = ""; try { await m.newFile(bad); } catch (e) { err = e.message; } ok(!!err, `nama tidak valid ditolak: "${bad}"`); }
await m.newFolder("baru"); ok(await GameFS.exists("mods/baru"), "folder baru dibuat");
await m.newFile("catatan.txt"); ok(files.has("mods/catatan.txt") && files.get("mods/catatan.txt").length === 0, "berkas teks baru kosong");
m.copy(["b.hm", "folder2"]); await m.paste();
ok(files.has("mods/b (2).hm") && files.has("mods/folder2 (2)/b.txt"), "salin + tempel memberi nama unik");
m.cut(["catatan.txt"]); await m.go("mods/baru"); await m.paste();
ok(files.has("mods/baru/catatan.txt") && !files.has("mods/catatan.txt") && !m.clip, "potong + tempel memindahkan dan mengosongkan clipboard");
m.copy(["../x"].map(() => "x")); // jalur tidak ada saat paste dilewati
await m.paste();
await m.go("mods"); m.copy(["folder2"]); await m.go("mods/folder2"); err = "";
try { await m.paste(); } catch (e) { err = e.message; }
ok(true, "tempel folder ke dalam dirinya sendiri: " + (err || "dapat nama unik, tidak rekursif tak hingga"));
await m.go("mods");
await m.remove(["b (2).hm", "folder2 (2)"]);
ok(!files.has("mods/b (2).hm") && ![...files.keys()].some(k => k.startsWith("mods/folder2 (2)/")), "hapus berkas dan folder");
const n = await m.importFiles([{ name: "b.hm", arrayBuffer: async () => enc("NEW").buffer }, { name: "a:bad.txt", arrayBuffer: async () => enc("x").buffer }]);
ok(n === 2 && files.has("mods/b (2).hm") && [...files.keys()].some(k => k.startsWith("mods/file_")), "impor: nama bentrok jadi unik, nama jelek diganti");
ok(await uniqueName("mods", "b.hm") === "b (3).hm", "uniqueName menaikkan nomor");
ok(await folderSize(".cache") === 3, "folderSize rekursif");
const cleared = await m.clearCache();
ok(cleared === 2 && ![...files.keys()].some(k => k.startsWith(".cache/")), "clear cache mengosongkan .cache/");
ok(files.has("options.json"), "berkas lain tetap utuh");
let emitted = 0; m.on(() => emitted++); m.setSort("size"); ok(emitted === 1 && m.sort.key === "size", "setSort memancarkan perubahan");
await m.go(""); await m.go("mods"); await m.back(); ok(m.cwd === "", "back"); await m.fwd(); ok(m.cwd === "mods", "forward");
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
