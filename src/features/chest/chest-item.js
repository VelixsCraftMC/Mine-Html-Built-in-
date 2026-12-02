import { drawModelIcon, DEFAULT_GUI } from "../blocks/entity-item-icon.js";
import { parseChestModel } from "./chest-model.js";
import { Display } from "../../render/display.js";

const TEX = 64;
const QUAD = [0, 1, 2, 0, 2, 3];

// Model item chest dari model + tekstur chest tunggal (tutup tertutup): bentuk 3D asli (14 x 14 x 14 px + gembok), bukan kubus.
// Di dunia/tangan, model diputar 180 derajat supaya gembok menghadap +Z (ke arah kamera di ruang item).
export function buildChestItemModel(entityData) {
  const { faces } = parseChestModel(entityData.models.normal, 0, 1, TEX, TEX);
  const image = document.createElement("canvas");
  image.width = image.height = TEX;
  const g = image.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(entityData.images.normal, 0, 0, TEX, TEX);
  const pos = [], uv = [], nor = [];
  for (const f of faces) {
    for (const i of QUAD) {
      const v = f.verts[i];
      pos.push((8 - v[0]) / 16, (v[1] - 8) / 16, (8 - v[2]) / 16);   // dasar sejajar dasar kubus item (y = -0,5)
      uv.push(f.uv[i][0], f.uv[i][1]);
      nor.push(-f.n[0], f.n[1], -f.n[2]);
    }
  }
  const mesh = {
    positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor),
    shades: new Float32Array(pos.length / 3).fill(1)
  };
  // display dari model (Blockbench): gui, firstperson_*hand, thirdperson_*hand. Yaw ikon = rotasi Y Java - 90 (sisi model Java).
  const display = entityData.models.normal.display || {}, gui = display.gui || DEFAULT_GUI;
  return { mesh, image, display, icon: drawModelIcon(faces, image, (gui.rotation[1] - 90) * Math.PI / 180, Display.lift({ translation: [0, 0, 0], ...gui })) };   // lift: ikon dinaikkan sedikit (assets/render/index.json icon.lift)
}
