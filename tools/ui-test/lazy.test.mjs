// Tes: screen malas (def.load) di ScreenManager: push/replace/open menunggu modul tanpa layar kosong, aksi basi dibatalkan,
// resize digabung per frame, screen di bawah menu jeda diperbarui jarang.
// Jalankan: node tools/ui-test/lazy.test.mjs
import { install } from "./fake-dom.mjs";
install();
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const { ScreenManager } = await import(P + "core/screen/screen-manager.js");
const { Screen } = await import(P + "core/screen/screen.js");
await import(P + "screens/index.js");
const { ScreenRegistry } = await import(P + "core/screen/screen-registry.js");

const tick = () => new Promise(r => setTimeout(r, 5));
let gate;
const lazyDef = (extra = {}) => {
  const d = { back: "close", pausesGame: true, ready: false, create: () => new Screen({}),
    load: () => new Promise(res => { gate = () => { res(); }; }), ...extra };
  return d;
};
const mk = defs => new ScreenManager({}, { get: id => defs[id], list: () => Object.entries(defs).map(([id, d]) => ({ id, ...d })) });

// push menunggu modul, layar lama tetap
{
  const defs = { hud: { create: () => new Screen({}) }, pause: lazyDef() };
  const m = mk(defs); m.open("hud");
  ok(m.push("pause") === null && m.top.id === "hud", "push screen malas: null dulu, HUD tetap tampil");
  gate(); await tick();
  ok(m.top.id === "pause" && m.stack.length === 2, "setelah modul siap, screen terbuka otomatis");
  ok(m.push("pause") === m.top, "sudah siap: push berikutnya sinkron dan tidak ganda");
}
// tumpukan berubah saat memuat: aksi basi dibatalkan
{
  const defs = { hud: { create: () => new Screen({}) }, pause: lazyDef(), other: { back: "close", create: () => new Screen({}) } };
  const m = mk(defs); m.open("hud");
  m.push("pause"); m.push("other");
  gate(); await tick();
  ok(m.top.id === "other" && m.stack.length === 2, "tumpukan berubah selagi memuat: pause basi tidak muncul");
}
// replace tidak meninggalkan layar kosong
{
  const defs = { hud: { create: () => new Screen({}) }, a: { back: "close", create: () => new Screen({}) }, b: lazyDef() };
  const m = mk(defs); m.open("hud"); m.push("a");
  m.replace("b");
  ok(m.top.id === "a", "replace ke screen malas: screen lama tetap sampai modul siap");
  gate(); await tick();
  ok(m.top.id === "b" && m.stack.length === 2, "replace selesai setelah modul siap");
}
// gagal memuat: boleh dicoba lagi
{
  let n = 0;
  const defs = { hud: { create: () => new Screen({}) }, x: lazyDef({ load: () => (++n === 1 ? Promise.reject(new Error("net")) : Promise.resolve()) }) };
  const m = mk(defs); m.open("hud");
  const err = console.error; console.error = () => {};
  m.push("x"); await tick();
  console.error = err;
  ok(m.stack.length === 1, "gagal memuat: tidak membuka apa-apa");
  m.push("x"); await tick();
  ok(m.top.id === "x", "dicoba lagi: berhasil");
}
// registry nyata: semua screen non-HUD malas, impor dinamis terselesaikan
{
  const lazy = ScreenRegistry.list().filter(d => d.load);
  ok(lazy.length >= 20 && !ScreenRegistry.get("hud").load, "daftar nyata: HUD langsung, sisanya malas (" + lazy.length + ")");
  let bad = 0;
  for (const d of lazy) { try { await d.load(); if (typeof d.Cls !== "function") bad++; } catch (e) { bad++; console.log("   gagal impor", d.id, e.message); } }
  ok(bad === 0, "semua modul screen malas termuat dan kelasnya ada");
}
// update dingin di bawah menu jeda
{
  const ups = { hud: 0, pause: 0 };
  const mkS = id => () => { const s = new Screen({}); s.update = () => { ups[id]++; }; return s; };
  const defs = { hud: { create: mkS("hud") }, pause: { pausesGame: true, create: mkS("pause") } };
  const m = mk(defs); m.open("hud"); m.push("pause");
  for (let i = 0; i < 40; i++) m.update(16);
  ok(ups.pause === 40 && ups.hud === 10, `HUD di bawah menu jeda diperbarui tiap 4 frame (${ups.hud}/40), menu teratas tiap frame`);
  m.close("pause"); ups.hud = 0;
  for (let i = 0; i < 8; i++) m.update(16);
  ok(ups.hud === 8, "tanpa jeda: HUD kembali tiap frame");
}
// resize digabung
{
  let n = 0;
  const defs = { hud: { create: () => { const s = new Screen({}); s.onResize = () => { n++; }; return s; } } };
  const m = mk(defs); m.open("hud"); n = 0;
  m.onResize(); m.onResize(); m.onResize();
  await new Promise(r => setTimeout(r, 40));
  ok(n === 1, "tiga resize beruntun = satu penataan ulang (" + n + ")");
}
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
