import { ICON_RES } from "../features/blocks/entity-item-icon.js";

const QUAD = [0, 1, 2, 0, 2, 3];
const UV4 = [[0, 0], [0, 1], [1, 1], [1, 0]];
const Z0 = 7.5, Z1 = 8.5;   // tebal sprite 1 px (item datar Java diekstrusi 1 px)

function alphaOf(img) {
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
  return { w, h, at: (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 128 };
}

// Mesh item datar (sprite) seperti item "generated" Java: sprite dua sisi + sisi tepi per piksel, tebal 1 px.
// Dibangun di ruang model Java lalu diputar 180 derajat seperti chest (renderer tangan memutarnya kembali).
// Dipakai item pintu dan semua blok bermode ikon 2D (properties.icon_mode = "2d"). Resolusi sprite bebas.
export function buildSpriteMesh(img) {
  const A = alphaOf(img), S = 16 / A.w;   // S = px model per piksel tekstur
  const pos = [], uv = [], nor = [];
  const quad = (verts, n, uvs) => {
    for (const i of QUAD) {
      const v = verts[i];
      pos.push((8 - v[0]) / 16, (v[1] - 8) / 16, (8 - v[2]) / 16);
      uv.push(uvs[i][0], uvs[i][1]);
      nor.push(-n[0], n[1], -n[2]);
    }
  };
  quad([[0, 16, Z1], [0, 0, Z1], [16, 0, Z1], [16, 16, Z1]], [0, 0, 1], UV4);
  quad([[16, 16, Z0], [16, 0, Z0], [0, 0, Z0], [0, 16, Z0]], [0, 0, -1], [[1, 0], [1, 1], [0, 1], [0, 0]]);
  for (let py = 0; py < A.h; py++) {
    for (let px = 0; px < A.w; px++) {
      if (!A.at(px, py)) continue;
      const x0 = px * S, x1 = x0 + S, y1 = 16 - py * S, y0 = y1 - S, c = (px + 0.5) / A.w, r = (py + 0.5) / A.h, uvs = [[c, r], [c, r], [c, r], [c, r]];
      if (!A.at(px - 1, py)) quad([[x0, y1, Z0], [x0, y0, Z0], [x0, y0, Z1], [x0, y1, Z1]], [-1, 0, 0], uvs);
      if (!A.at(px + 1, py)) quad([[x1, y1, Z1], [x1, y0, Z1], [x1, y0, Z0], [x1, y1, Z0]], [1, 0, 0], uvs);
      if (!A.at(px, py - 1)) quad([[x1, y1, Z1], [x1, y1, Z0], [x0, y1, Z0], [x0, y1, Z1]], [0, 1, 0], uvs);
      if (!A.at(px, py + 1)) quad([[x1, y0, Z0], [x1, y0, Z1], [x0, y0, Z1], [x0, y0, Z0]], [0, -1, 0], uvs);
    }
  }
  return {
    positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor),
    shades: new Float32Array(pos.length / 3).fill(1)
  };
}

// Model item lengkap dari sprite: mesh + ikon datar tajam; display = transform tangan / item jatuh (sudah dinormalkan)
export function buildSpriteItem(img, display, iconLift = 0) {   // iconLift = geser ikon ke atas (px GUI 16)
  const icon = document.createElement("canvas");
  icon.width = icon.height = ICON_RES;
  const g = icon.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, -iconLift * ICON_RES / 16, ICON_RES, ICON_RES);
  return { mesh: buildSpriteMesh(img), image: img, display, icon, sprite: true };
}
