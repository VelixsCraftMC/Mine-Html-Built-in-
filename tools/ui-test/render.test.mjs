// Tes logika render blok: jenis render dari JSON, transform display ala Blockbench, model Blockbench, ikon tanpa batas ukuran, kaca
import { install } from "./fake-dom.mjs";
import { readFileSync } from "node:fs";
install();
const P = new URL("../../src/", import.meta.url).pathname, A = new URL("../../assets/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const json = p => JSON.parse(readFileSync(A + p, "utf8"));

const { RenderTypes } = await import(P + "render/render-types.js");
await RenderTypes.load(async url => json(url.replace("assets/", "")));
ok(RenderTypes.name("sod") === "model", "alias \"sod\" = model");
ok(RenderTypes.name("glass") === "glass" && RenderTypes.name(undefined) === "solid", "glass dikenal; kosong = solid (default_type dari JSON)");
const g = RenderTypes.get("glass"), s = RenderTypes.get("solid"), m = RenderTypes.get("model");
ok(s.ao && s.opaque && !s.cull_same, "solid: AO, opaque");
ok(!g.ao && !g.opaque && g.cull_same && g.keep_lod, "glass: tanpa AO, tidak opaque, sisi antar kaca dibuang, tetap digambar di chunk jauh");
ok(m.shape === "model" && !m.opaque && m.facing, "model: bentuk model, facing");
ok(RenderTypes.resolve({ render: "model" }, true, false).generic === true, "model + elements = renderer generik");
ok(RenderTypes.resolve({}, false, true).own === true && !RenderTypes.resolve({}, false, true).generic, "blok entitas (chest) tetap renderer sendiri");

const { Display, normalizeSlot } = await import(P + "render/display.js");
const d0 = Display.normalize({});
ok(d0.gui.rotation[1] === 45 && d0.gui.scale[0] === 0.625 && d0.gui.fit_to_frame === true, "slot gui bawaan dari JSON ([30,45,0], 0.625, fit_to_frame)");
ok(d0.firstperson_lefthand.rotation[1] === -135 && d0.thirdperson_righthand.rotation[0] === 70, "slot tangan bawaan dari JSON");
const d1 = Display.normalize({ item_display_transforms: { gui: { rotation: [10, 20, 0], scale: 2 } } });
ok(d1.gui.fit_to_frame === false && d1.gui.scale[1] === 2 && d1.gui.translation[0] === 0, "slot yang ada dipakai apa adanya (tanpa fit_to_frame = ikon boleh keluar slot)");
ok(d1.ground.translation[1] === 3, "slot yang tidak ada memakai bawaan");
ok(near(Display.guiYaw(d0.gui), -Math.PI / 4), "yaw ikon bawaan = -45 derajat (sama dengan tampilan lama)");

const lifted = Display.lift({ rotation: [30, 45, 0], translation: [0, -0.75, 0], scale: [1, 1, 1] });
ok(near(lifted.translation[1], 0.25), "icon.lift menaikkan ikon model 3D (chest -0,75 -> +0,25 px model)");
ok(Display.normalize({}, true).firstperson_righthand.scale[0] === 0.5 && Display.normalize({}, true).ground.scale[0] === 0.5, "item datar (2D) memakai bawaan display_2d untuk tangan dan tanah");

// ikon: tanpa batas ukuran
const { drawModelIcon, ICON_RES } = await import(P + "features/blocks/entity-item-icon.js");
const long = n => [{ n: [0, 0, 1], verts: [[-16 * n, 16, 8], [-16 * n, 0, 8], [16 * n + 16, 0, 8], [16 * n + 16, 16, 8]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] }];
const img = { width: 16, height: 16 };
const flat = { rotation: [0, 0, 0], translation: [0, 0, 0], scale: 1, flat: true, sharp: true };
const small = drawModelIcon(long(0), img, 0, flat);
const big = drawModelIcon(long(3), img, 0, flat);
ok(small.width === ICON_RES, "model muat slot: kanvas 1 slot");
ok(big.width > ICON_RES * 3, `model 7 slot lebar: kanvas diperlebar tanpa batas 2 slot (${big.width}px)`);
const fit = drawModelIcon(long(3), img, 0, { ...flat, fit_to_frame: true });
ok(fit.width === ICON_RES, "fit_to_frame: ikon dijepit ke bingkai slot");

// model Blockbench
const { parseModelFaces } = await import(P + "render/model-faces.js");
const slab = json("models/block/dirt_slab.json");
const pf = parseModelFaces(slab, 16);
ok(pf.faces.length === 6 && pf.slots === 1, "dirt_slab: 6 sisi, 1 tekstur");
ok(pf.bounds[4] === 8 && pf.bounds[3] === 16, "kotak batas model = setengah tinggi");
const rot = parseModelFaces({ textures: { 0: "a" }, elements: [{ from: [0, 0, 0], to: [16, 16, 16], rotation: { angle: 90, axis: "y", origin: [8, 8, 8] }, faces: { north: { uv: [0, 0, 16, 16], texture: "#0" } } }] });
ok(near(rot.faces[0].n[0], -1) || near(rot.faces[0].n[0], 1), "rotasi elemen memutar normal sisi");

// store + kotak tabrakan sesuai arah hadap
const { ModelBlockStore } = await import(P + "render/model-store.js");
const cells = new Map(), cbs = [];
const grid = { get: (x, y, z) => cells.get(`${x},${y},${z}`) || 0, onChange: f => cbs.push(f) };
const defs = new Map([[7, { modelData: { bounds: [0, 0, 0, 16, 8, 8] } }]]);
const st = new ModelBlockStore(grid, defs);
cells.set("1,2,3", 7); cbs.forEach(f => f(1, 2, 3));
ok(st.at(1, 2, 3) && st.at(1, 2, 3).facing === 0, "blok model terdaftar saat dipasang");
const bx = [0, 0, 0, 0, 0, 0];
st.boxAt(1, 2, 3, bx);
ok(near(bx[4], 2.5) && near(bx[5] - bx[2], 0.5) && near(bx[3] - bx[0], 1), "kotak tabrakan setengah tinggi, setengah dalam (arah 0)");
st.place(1, 2, 3, 1); st.boxAt(1, 2, 3, bx);
ok(near(bx[3] - bx[0], 0.5) && near(bx[5] - bx[2], 1), "kotak ikut berputar sesuai arah hadap");
cells.delete("1,2,3"); cbs.forEach(f => f(1, 2, 3));
ok(st.at(1, 2, 3) === null && st.byDef.get(7).size === 0, "data dibuang saat blok hilang");

console.log(fails ? `${fails} GAGAL` : "semua lulus");
process.exit(fails ? 1 : 0);
