import { drawModelIcon } from "../blocks/entity-item-icon.js";
import { parseBedWhole } from "./bed-model.js";
import { Display } from "../../render/display.js";

const TEX = 64;
const QUAD = [0, 1, 2, 0, 2, 3];
const SHIFT = [0, 3.5, -8];     // bed utuh (16 x 9 x 32 px) dipusatkan ke (8, 8, 8) seperti model kubus lain
const MESH_SCALE = 0.5;         // bed dua sel: mesh item dikecilkan separuh supaya item jatuh dan benda di tangan tidak sebesar dua blok

// display (gaya Blockbench / item model Java): gui = ikon inventory, firstperson / thirdperson = di tangan.
// Slot yang tidak ditulis memakai bawaan assets/render/index.json (Display.normalize). Dalam ruang item bed menghadap +Z (kamera);
// di tangan model diputar 180 derajat oleh HeldBlock (sama dengan chest).
const GUI = { rotation: [30, 135, 0], translation: [0, 0, 0], scale: [0.4, 0.4, 0.4] };
const HAND1 = { rotation: [0, 75, 0], scale: [0.75, 0.75, 0.75] };
const HAND3 = { translation: [0, 3, 0], rotation: [75, 45, 0], scale: [0.5, 0.5, 0.5] };
const DISPLAY = Display.normalize({ display: {
  gui: GUI, firstperson_righthand: HAND1, firstperson_lefthand: HAND1, thirdperson_righthand: HAND3, thirdperson_lefthand: HAND3
} });

// Model item bed dari berkas geo + tekstur bed (Bedrock): bed utuh, bukan kubus. Mengembalikan { mesh, image, display, icon }.
export function buildBedItemModel(entityData) {
  const { faces: raw } = parseBedWhole(entityData.models.geo, 0, 1, TEX, TEX);
  const faces = raw.map(f => ({ n: f.n, uv: f.uv, verts: f.verts.map(v => [v[0] + SHIFT[0], v[1] + SHIFT[1], v[2] + SHIFT[2]]) }));
  const image = document.createElement("canvas");
  image.width = image.height = TEX;
  const g = image.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(entityData.images.main, 0, 0, TEX, TEX);
  const pos = [], uv = [], nor = [];
  for (const f of faces) {
    for (const i of QUAD) {
      const v = f.verts[i];
      pos.push((8 - v[0]) / 16 * MESH_SCALE, (v[1] - 8) / 16 * MESH_SCALE, (8 - v[2]) / 16 * MESH_SCALE);   // putar 180 derajat (sama dengan chest-item.js)
      uv.push(f.uv[i][0], f.uv[i][1]);
      nor.push(-f.n[0], f.n[1], -f.n[2]);
    }
  }
  const mesh = {
    positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor),
    shades: new Float32Array(pos.length / 3).fill(1)
  };
  const gui = Display.lift(DISPLAY.gui);   // ikon dinaikkan sedikit (icon.lift), sama dengan chest
  return { mesh, image, display: DISPLAY, icon: drawModelIcon(faces, image, Display.guiYaw(gui), gui) };
}
