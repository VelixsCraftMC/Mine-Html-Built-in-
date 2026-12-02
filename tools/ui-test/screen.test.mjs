import { install } from "./fake-dom.mjs";
install();
const P = new URL("../../src/", import.meta.url).pathname;
const { UiDemoScreen } = await import(P + "screens/ui-demo/ui-demo-screen.js");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function make(footer) {
  const calls = { closed: null, replaced: null };
  const ctx = { options: { guiScale: 0 }, screens: { close: id => { calls.closed = id; }, replace: (id, p) => { calls.replaced = [id, p]; } } };
  const s = new UiDemoScreen(ctx, { footer });
  s.id = "ui-demo";
  s.onResize(852, 393);   // dpr 2 -> 1704 x 786 px perangkat
  return { s, calls };
}
const ev = (type, x, y, id = 1) => ({ type, pointerType: "touch", pointerId: id, clientX: x, clientY: y, button: 0, preventDefault() {} });
const fire = (surf, type, e) => (surf.vp.ls[type] || []).forEach(f => f(e));
// pusat elemen dalam koordinat client (CSS px)
function center(surf, el, cellIdx = null) {
  const k = surf.k, dpr = 2, vpTop = parseFloat(surf.vp.style.top);
  let gx = surf.left + el.dx + el.w / 2;
  if (cellIdx !== null) { const c = el.cells[cellIdx]; gx = surf.left + el.dx + c.x + c.cw / 2; }
  const px = surf.ox0 + gx * k, py = vpTop + el.y * k + el.h * k / 2 - surf.scroll;
  return { x: px / dpr, y: py / dpr };
}
const find = (surf, pred) => surf.items.find(pred);
const labelOf = el => el.cells ? el.cells.map(c => typeof c.def.label === "function" ? c.def.label() : c.def.label || (c.def.fmt && c.def.fmt(c.def.value()))) : null;

// ---- layout tiga mode ----
for (const f of ["bottom", "top", "none"]) {
  const { s } = make(f);
  const b = s.body, k = b.k;
  const oy = s.g.oy0, bt = (parseFloat(b.vp.style.top) - oy) / k, bh = parseFloat(b.vp.style.height) / k, ft = s.foot ? (parseFloat(s.foot.vp.style.top) - oy) / k : null;
  console.log(f, "gw/gh", s.g.gw, s.g.gh, "body top/h (GUI):", bt, bh, "foot top:", ft);
  if (f === "bottom") ok(bt === 33 && bh === 130 && ft === 163, "bottom: body 33..163, footer 163..196");
  if (f === "top") ok(bt === 66 && bh === 130 && ft === 33, "top: footer 33..66 (di bawah judul), body 66..196");
  if (f === "none") ok(bt === 33 && bh === 163 && !s.foot, "none: tanpa footer, body 33..196");
  s.dispose();
}

// ---- elemen footer rata tengah vertikal ----
{
  const { s } = make("bottom");
  const row = s.foot.items[0];
  console.log("footer row y", row.y, "w", row.w, "cells", row.cells.map(c => [c.x, c.cw]));
  ok(row.y === 6, "tombol footer y=6 di dalam strip 33 (sama dengan Minecraft: gh-27)");
  ok(row.w === 204 && row.cells[0].cw === 100 && row.cells[1].x === 104 && row.cells[1].cw === 100, "dua tombol footer: 100 + 4 + 100");
  ok(s.foot.vp.children[0].children.length > 0, "footer tidak bergulir (bar mati)");
  s.dispose();
}

// ---- susunan isi + culling ----
{
  const { s } = make("bottom");
  const b = s.body;
  const ys = b.items.map(e => e.y);
  console.log("n items", b.items.length, "contentH(GUI)", b.contentH / b.k, "viewGui", b.viewGui);
  ok(ys.every((y, i) => i === 0 || y >= ys[i - 1] + b.items[i - 1].h), "elemen tidak saling menimpa");
  ok(b.contentH > b.viewH, "isi lebih tinggi dari layar (bisa digulir)");
  const shown = b.items.filter(e => e.shown).length, total = b.items.length;
  ok(shown > 0 && shown < total, `culling: ${shown}/${total} elemen tampil di awal`);
  const last = b.items[b.items.length - 1];
  ok(!last.shown, "elemen paling bawah belum dimunculkan");
  b.setScroll(1e9);
  ok(last.shown && !b.items[0].shown, "gulir ke dasar: elemen bawah muncul, elemen paling atas disembunyikan");
  ok(b.scroll === Math.round(b.contentH - b.viewH), "gulir dijepit di dasar");
  b.setScroll(0);
  s.dispose();
}

// ---- ketuk tombol (toggle) ----
{
  const { s, calls } = make("bottom");
  const b = s.body;
  const tog = find(b, e => e.cells && e.cells.length === 1 && labelOf(e)[0].startsWith("Toggle"));
  // gulir agar terlihat penuh
  b.setScroll(tog.y * b.k - 10);
  const c = center(b, tog);
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y));
  ok(tog.cells[0].litFlag, "pointerdown: widget menyala");
  fire(b, "pointerup", ev("pointerup", c.x, c.y));
  ok(!tog.cells[0].litFlag, "pointerup: sorot padam");
  ok(labelOf(tog)[0] === "Toggle: ON", "ketukan menjalankan onClick (Toggle: ON)");
  s.dispose();
}

// ---- pilih Option 2 (selected) ----
{
  const { s } = make("bottom");
  const b = s.body;
  const row = find(b, e => e.cells && e.cells.length === 3 && labelOf(e)[0] === "Option 1");
  b.setScroll(row.y * b.k - 10);
  const c = center(b, row, 1);
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y)); fire(b, "pointerup", ev("pointerup", c.x, c.y));
  const sel = row.cells.map(x => !!x.def.selected());
  console.log("selected", sel);
  ok(sel[1] && !sel[0] && !sel[2], "buttonRow: Option 2 terpilih");
  ok(row.cells.reduce((a, x) => a + x.cw, 0) + 2 * row.gap === row.w, "lebar 3 tombol + 2 celah = lebar baris");
  s.dispose();
}

// ---- tombol disabled tidak bereaksi, tapi punya tooltip + catatan ----
{
  const { s } = make("bottom");
  const b = s.body;
  const dis = find(b, e => e.cells && labelOf(e)[0] === "Disabled (no onClick)");
  ok(dis.cells[0].enabled === false, "tanpa onClick = disabled");
  b.setScroll(dis.y * b.k - 10);
  let shownTip = null;
  s.tip.show = (rows) => { shownTip = rows; };
  const c = center(b, dis);
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y));
  await sleep(420);
  console.log("tip rows", JSON.stringify(shownTip));
  const lastRow = shownTip && shownTip[shownTip.length - 1];
  ok(shownTip && shownTip.length >= 2 && lastRow.color === "gray" && /Not available/.test(lastRow.text), "tahan jari = tooltip + catatan abu-abu untuk disabled");
  fire(b, "pointerup", ev("pointerup", c.x, c.y));
  s.dispose();
}

// ---- tooltip pada teks ----
{
  const { s } = make("bottom");
  const b = s.body;
  const lab = find(b, e => e.tipTarget);
  b.setScroll(lab.y * b.k - 10);
  let rows = null; s.tip.show = r => { rows = r; };
  const k = b.k, c = { x: (b.ox0 + (b.left + lab.dx + 10) * k) / 2, y: (parseFloat(b.vp.style.top) + lab.y * k - b.scroll + 3 * k) / 2 };
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y)); await sleep(420);
  ok(rows && /Any text can have a tooltip/.test(rows[0].text), "teks dengan tip menampilkan tooltip");
  fire(b, "pointerup", ev("pointerup", c.x, c.y));
  s.dispose();
}

// ---- slider: geser mendatar ----
{
  const { s } = make("bottom");
  const b = s.body;
  const sl = find(b, e => e.cells && e.cells.length === 1 && e.cells[0].isSlider && !e.cells[0].def.deferred);
  b.setScroll(sl.y * b.k - 10);
  const cell = sl.cells[0], c = center(b, sl), k = b.k;
  const startScroll = b.scroll;
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y));
  const xr = (b.ox0 + (b.left + sl.dx + sl.w - 4) * k) / 2;   // dekat ujung kanan
  fire(b, "pointermove", ev("pointermove", xr, c.y + 1));
  console.log("volume after drag right", cell.def.value());
  ok(cell.def.value() === 100, "geser ke kanan: Volume = 100");
  ok(b.scroll === startScroll, "geser mendatar di slider tidak menggulir daftar");
  const xl = (b.ox0 + (b.left + sl.dx + 2) * k) / 2;
  fire(b, "pointermove", ev("pointermove", xl, c.y + 1));
  ok(cell.def.value() === 0, "geser ke kiri: Volume = 0");
  fire(b, "pointerup", ev("pointerup", xl, c.y + 1));
  s.dispose();
}

// ---- slider deferred: nilai baru dipakai saat jari dilepas ----
{
  const { s } = make("bottom");
  const b = s.body;
  const sl = find(b, e => e.cells && e.cells[0].isSlider && e.cells[0].def.deferred);
  b.setScroll(sl.y * b.k - 10);
  const cell = sl.cells[0], c = center(b, sl), k = b.k;
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y));
  fire(b, "pointermove", ev("pointermove", (b.ox0 + (b.left + sl.dx + sl.w - 4) * k) / 2, c.y + 1));
  ok(cell.def.value() === 8 && cell.pend === 16, "deferred: selama geser nilai belum diterapkan (pend=16)");
  fire(b, "pointerup", ev("pointerup", (b.ox0 + (b.left + sl.dx + sl.w - 4) * k) / 2, c.y + 1));
  ok(cell.def.value() === 16 && cell.pend === null, "deferred: diterapkan saat jari dilepas");
  s.dispose();
}

// ---- geser vertikal = gulir, bukan ketukan ----
{
  const { s } = make("bottom");
  const b = s.body;
  const tog = find(b, e => e.cells && labelOf(e)[0] && String(labelOf(e)[0]).startsWith("Toggle"));
  b.setScroll(tog.y * b.k - 10);
  const before = labelOf(tog)[0], s0 = b.scroll, c = center(b, tog);
  fire(b, "pointerdown", ev("pointerdown", c.x, c.y));
  fire(b, "pointermove", ev("pointermove", c.x, c.y - 40));
  fire(b, "pointerup", ev("pointerup", c.x, c.y - 40));
  ok(b.scroll > s0, "geser ke atas menggulir daftar ke bawah");
  ok(labelOf(tog)[0] === before, "geseran tidak dihitung sebagai ketukan");
  ok(b.track.style.display === "block", "bilah gulir tampil saat isi lebih tinggi");
  s.dispose();
}

// ---- Done menutup, tombol layout memanggil replace ----
{
  const { s, calls } = make("bottom");
  const done = s.foot.items[0], c = center(s.foot, done, 0);
  fire(s.foot, "pointerdown", ev("pointerdown", c.x, c.y)); fire(s.foot, "pointerup", ev("pointerup", c.x, c.y));
  ok(calls.closed === "ui-demo", "tombol Done footer memanggil close(id)");
  const lay = find(s.body, e => e.cells && e.cells.length === 3 && labelOf(e)[0] === "Footer Bottom");
  s.body.setScroll(0);
  const c2 = center(s.body, lay, 1);
  fire(s.body, "pointerdown", ev("pointerdown", c2.x, c2.y)); fire(s.body, "pointerup", ev("pointerup", c2.x, c2.y));
  ok(calls.replaced && calls.replaced[1].footer === "top", "tombol 'Footer Top' = replace(ui-demo, { footer: top })");
  s.dispose();
}

// ---- ukuran layar sempit: kolom mengecil, tidak meluber ----
{
  const calls = {};
  const ctx = { options: { guiScale: 0 }, screens: { close() {}, replace() {} } };
  const s = new UiDemoScreen(ctx, { footer: "bottom" }); s.id = "ui-demo";
  window.devicePixelRatio = 1;
  s.onResize(360, 640);
  const b = s.body;
  console.log("portrait: k", b.k, "gw", b.gw, "colW", b.colW);
  ok(b.colW + 2 * 14 <= b.gw, "layar potret sempit: kolom + bilah gulir muat di lebar GUI");
  ok(b.items.every(e => e.w <= b.colW), "lebar elemen <= lebar kolom");
  const row3 = find(b, e => e.cells && e.cells.length === 3 && labelOf(e)[0] === "Footer Bottom");
  ok(row3.cells.every(c => c.cw >= 20), "tiga tombol tetap >= 20 px");
  s.dispose(); window.devicePixelRatio = 2;
}

// ---- dispose bersih ----
{
  const { s } = make("top");
  const root = s.root, vp = s.body.vp;
  s.dispose();
  ok(Object.values(vp.ls || {}).every(a => a.length === 0) || vp.ls === undefined, "dispose: semua listener dilepas");
  ok(s.root === null, "dispose: root dilepas");
}
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
