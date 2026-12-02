import { drawModelIcon } from "../features/blocks/entity-item-icon.js";
import { parseModelFaces, textureKeys } from "./model-faces.js";
import { Display } from "./display.js";

const QUAD = [0, 1, 2, 0, 2, 3];

// Data model sebuah blok bentuk "model" (render: "model"): sisi, kotak batas, dan atlas teksturnya. Dibuat sekali per blok saat memuat.
// src = { model: JSON Blockbench, images: { kunciTekstur: gambar } }. Mengembalikan { faces, bounds, canvas, slots } atau null bila kosong.
export function buildModelData(src) {
  const keys = textureKeys(src.model);
  const imgs = keys.map(k => src.images[k]).filter(Boolean);
  if (!imgs.length) return null;
  const px = Math.max(16, ...imgs.map(i => Math.max(i.width, i.height)));
  const { faces, bounds, slots } = parseModelFaces(src.model, px);
  if (!faces.length) return null;
  const canvas = document.createElement("canvas");
  canvas.width = px * slots; canvas.height = px;
  const g = canvas.getContext("2d");
  g.imageSmoothingEnabled = false;
  keys.forEach((k, i) => { if (src.images[k]) g.drawImage(src.images[k], i * px, 0, px, px); });
  return { faces, bounds, canvas, slots, display: Display.normalize(src.model) };
}

// Model item (ikon GUI, item jatuh, blok di tangan) dari data model: bentuk 3D asli, transform dari item_display_transforms.
// Konversi ke ruang kita sama dengan chest (X dan Z dibalik); HeldBlock memutar model entitas 180 derajat lagi.
export function buildModelItem(data) {
  const pos = [], uv = [], nor = [];
  for (const f of data.faces) {
    for (const i of QUAD) {
      const v = f.verts[i];
      pos.push((8 - v[0]) / 16, (v[1] - 8) / 16, (8 - v[2]) / 16);
      uv.push(f.uv[i][0], f.uv[i][1]);
      nor.push(-f.n[0], f.n[1], -f.n[2]);
    }
  }
  const mesh = { positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor), shades: new Float32Array(pos.length / 3).fill(1) };
  const gui = Display.lift(data.display.gui);
  return { mesh, image: data.canvas, display: data.display, icon: drawModelIcon(data.faces, data.canvas, Display.guiYaw(gui), gui) };
}
