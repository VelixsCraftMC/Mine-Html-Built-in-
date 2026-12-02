import { BlockTypes } from "./block-types.js";

const EPS = 1e-3;
const r = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const nb = [0, 0, 0, 0, 0, 0];

// Sisi blok 3D (pintu, chest, model Blockbench) yang TIDAK perlu digambar: sisi yang rata dengan batas sel dan menempel pada blok
// penuh (opaque) di sebelahnya, mis. dasar chest / pintu di atas tanah, atau sisi pintu yang menempel dinding. Sisi itu tidak pernah terlihat.
// verts = 4 titik sisi di ruang model (px 0..16) sebelum diputar; k = arah hadap; rotX / rotZ = putaran sel milik renderer.
// Sisi yang tidak rata dengan batas sel (chest lebih kecil dari sel, daun pintu tipis) selalu digambar.
export function faceHidden(grid, cx, cy, cz, verts, k, rotX, rotZ) {
  for (let i = 0; i < 4; i++) {
    const v = verts[i], rx = v[0] - 8, rz = v[2] - 8;
    r[i * 3] = (8 + rotX(k, rx, rz)) / 16; r[i * 3 + 1] = v[1] / 16; r[i * 3 + 2] = (8 + rotZ(k, rx, rz)) / 16;
  }
  for (let a = 0; a < 3; a++) {
    const p = r[a];
    let lo = true, hi = true;
    for (let i = 0; i < 4; i++) {
      const c = r[i * 3 + a];
      if (Math.abs(c) > EPS) lo = false;
      if (Math.abs(c - 1) > EPS) hi = false;
    }
    if (!lo && !hi) continue;
    const d = hi ? 1 : -1, nx = cx + (a === 0 ? d : 0), ny = cy + (a === 1 ? d : 0), nz = cz + (a === 2 ? d : 0), id = grid.get(nx, ny, nz);
    if (id === 0) continue;
    if (BlockTypes.opaque[id] === 1) return true;          // blok penuh menempel: sisi tertutup
    // Tetangga model Blockbench (mis. dirt slab): menyatu bila sisi tetangga yang berhadapan rata dengan batas sel dan menutupi seluruh sisi ini
    const def = BlockTypes.get(id);
    if (!def || !def.render || !def.render.generic || !grid.shape || !grid.shape(id, nx, ny, nz, nb)) continue;
    const o = [nx, ny, nz], fl = d > 0 ? nb[a] - o[a] : nb[a + 3] - o[a] - 1;   // jarak sisi tetangga yang berhadapan dari batas sel
    if (Math.abs(fl) > EPS) continue;
    let covers = true;
    for (let t = 1; t <= 2 && covers; t++) {
      const u = (a + t) % 3;
      let lo = Infinity, hi2 = -Infinity;
      for (let i = 0; i < 4; i++) { const c = r[i * 3 + u]; if (c < lo) lo = c; if (c > hi2) hi2 = c; }
      if (nb[u] - o[u] > lo + EPS || nb[u + 3] - o[u] < hi2 - EPS) covers = false;
    }
    if (covers) return true;
  }
  return false;
}
