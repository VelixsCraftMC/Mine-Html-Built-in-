import { install } from "./fake-dom.mjs";
install();
const P = new URL("../../src/", import.meta.url).pathname;
const { drawSegs, segsWidth, textWidth } = await import(P + "features/chat/pixel-text.js");
const { wrapSegs } = await import(P + "features/placeholders/wrap-segs.js");
const { richText } = await import(P + "ui/ui-label.js");
const { zones, footerWidth } = await import(P + "ui/ui-metrics.js");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };

// richText
let r = richText("a **b** __c__ **__d__** \\*e");
console.log(JSON.stringify(r));
ok(r.map(s => s.text).join("") === "a b c d *e", "richText teks polos");
ok(r.find(s => s.text === "b").bold && !r.find(s => s.text === "b").underline, "richText bold");
ok(r.find(s => s.text === "c").underline && !r.find(s => s.text === "c").bold, "richText underline");
ok(r.find(s => s.text === "d").bold && r.find(s => s.text === "d").underline, "richText keduanya");
ok(richText("x", { bold: true })[0].bold === true, "richText gaya dasar");

// lebar
ok(segsWidth([{ text: "ab" }]) === 12 && textWidth("ab") === 12, "segsWidth normal = 12");
ok(segsWidth([{ text: "ab", bold: true }]) === 14, "segsWidth bold = 14");

// drawSegs: underline di baris 8, bayangan baris 9; bold melebar
const cv = document.createElement("canvas");
drawSegs(cv, [{ text: "ab", color: "white", underline: true }], 20, 10);
const d = cv.getContext("2d").last.data, A = (x, y) => d[(y * 20 + x) * 4 + 3];
ok(A(2, 8) === 255 && A(11, 8) === 255, "underline baris 8 menutupi huruf");
ok(A(11, 8) === 255 && A(12, 8) === 0, "underline berhenti di ujung teks (ink x<=11)");
ok(A(12, 9) === 255 && A(13, 9) === 0, "bayangan underline sampai x=12");
ok(A(5, 9) === 255, "bayangan underline di baris 9");
ok(A(2, 0) === 0 && A(2, 1) === 255, "huruf mulai di baris 1");
drawSegs(cv, [{ text: "a", color: "white", bold: true }], 20, 10);
const d2 = cv.getContext("2d").last.data;
ok(d2[(3 * 20 + 8) * 4 + 3] === 255, "bold: kolom ke-9 terisi (bayangan +2)");
drawSegs(cv, [{ text: "a", color: "white" }], 20, 10);
ok(cv.getContext("2d").last.data[(3 * 20 + 8) * 4 + 3] === 0, "normal: kolom ke-9 kosong");

// wrapSegs dengan flag
const meas = () => 6;
const w1 = wrapSegs([{ text: "aaa bbb ccc", color: "white", bold: true }], 48, meas);
console.log(JSON.stringify(w1));
ok(w1.length === 3 && w1.every(l => l[0].bold === true), "wrap: bold menambah lebar dan flag terbawa");
const w2 = wrapSegs([{ text: "aaa bbb ccc", color: "white" }], 48, meas);
ok(w2.length === 2, "wrap: tanpa bold muat 2 baris");
const w3 = wrapSegs([{ text: "ab", color: "red" }, { text: "cd", color: "red", underline: true }], 100, meas);
ok(w3[0].length === 2 && w3[0][1].underline === true, "wrap: segmen beda flag tidak digabung");

// zones
const zb = zones("bottom", 196), zt = zones("top", 196), zn = zones("none", 196);
console.log(JSON.stringify({ zb, zt, zn }));
ok(zb.body.y === 33 && zb.body.h === 130 && zb.foot.y === 163, "zones bottom");
ok(zt.foot.y === 33 && zt.body.y === 66 && zt.body.h === 130, "zones top");
ok(zn.foot.h === 0 && zn.body.h === 163, "zones none");
ok(footerWidth(1) === 200 && footerWidth(2) === 204 && footerWidth(3) === 310, "footerWidth");
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
