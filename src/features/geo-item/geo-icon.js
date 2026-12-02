import { drawModelIcon } from "../blocks/entity-item-icon.js";

// Ikon GUI item geo memakai rantai transform Minecraft: titik (px model, pusat 8) -> skala -> putar (Rx, lalu Ry, lalu Rz pada vektor
// menurut JOML rotationXYZ = Rx * Ry * Rz) -> geser, lalu diproyeksikan ortografis (Y atas = layar atas, +Z ke arah penonton).
// drawModelIcon hanya mendukung yaw + miring, jadi titik dan normal dihitung dulu di sini, lalu digambar tanpa transform tambahan.
const DEG = Math.PI / 180;
const rx = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const ry = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rz = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
const turn = (v, r) => rx(ry(rz(v, r[2] * DEG), r[1] * DEG), r[0] * DEG);

export function buildGeoIcon(faces, image, gui) {
  const r = gui.rotation || [0, 0, 0], t = gui.translation || [0, 0, 0];
  const s = Array.isArray(gui.scale) ? gui.scale[0] : (typeof gui.scale === "number" ? gui.scale : 1);
  const out = faces.map(f => ({
    n: turn(f.n, r),
    verts: f.verts.map(v => {
      const p = turn([(v[0] - 8) * s, (v[1] - 8) * s, (v[2] - 8) * s], r);
      return [p[0] + t[0] + 8, p[1] + t[1] + 8, p[2] + t[2] + 8];
    }),
    uv: f.uv
  }));
  return drawModelIcon(out, image, 0, { rotation: [0, 0, 0], translation: [0, 0, 0], scale: 1 });
}
