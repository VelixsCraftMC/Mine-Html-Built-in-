import { BlockLight } from "./block-light.js";
import { BlockTypes } from "./block-types.js";

const OPAQUE = BlockTypes.opaque;   // 0 = tidak menutup cahaya/AO (kaca, chest, pintu, model: lebih kecil dari satu sel)
const AO_SOLID = 0.2;               // kecerahan sudut yang tertutup blok (Minecraft)
const AXV = [1, 0, 0, 0, 1, 0, 0, 0, 1];   // vektor satuan sumbu x, y, z

// Sel yang menutup cahaya/AO: hanya blok penuh
export const occludes = (grid, x, y, z) => { const id = grid.get(x, y, z); return id !== 0 && OPAQUE[id] !== 0; };

// Level cahaya sel; sel transparan berisi blok entitas (chest) tidak gelap: ambil yang tertinggi dari sel atas dan samping
export function cellLight(grid, light, x, y, z) {
  const id = grid.get(x, y, z);
  if (id === 0 || OPAQUE[id] !== 0) return light.level(x, y, z);
  return Math.max(light.level(x, y + 1, z), light.level(x + 1, y, z), light.level(x - 1, y, z), light.level(x, y, z + 1), light.level(x, y, z - 1));
}

// Shade satu sudut: cahaya rata-rata 4 sel x ambient occlusion. (fx, fy, fz) = sel di depan sisi; u, v = dua sumbu singgung sisi;
// su, sv = arah sudut pada sumbu itu (-1/+1). Dipakai mesher chunk (kubus) dan renderer blok kecil (model, chest, pintu).
export function cornerAt(grid, light, fx, fy, fz, u, v, su, sv) {
  const ux = AXV[u * 3] * su, uy = AXV[u * 3 + 1] * su, uz = AXV[u * 3 + 2] * su;
  const vx = AXV[v * 3] * sv, vy = AXV[v * 3 + 1] * sv, vz = AXV[v * 3 + 2] * sv;
  const lf = cellLight(grid, light, fx, fy, fz);
  const s1 = occludes(grid, fx + ux, fy + uy, fz + uz), s2 = occludes(grid, fx + vx, fy + vy, fz + vz);
  const l1 = s1 ? lf : cellLight(grid, light, fx + ux, fy + uy, fz + uz);
  const l2 = s2 ? lf : cellLight(grid, light, fx + vx, fy + vy, fz + vz);
  let l3, o3;
  if (s1 && s2) { l3 = l1; o3 = AO_SOLID; } // sudut dalam: diagonal tidak terlihat, pakai sisi
  else {
    const sol = occludes(grid, fx + ux + vx, fy + uy + vy, fz + uz + vz);
    l3 = sol ? lf : cellLight(grid, light, fx + ux + vx, fy + uy + vy, fz + uz + vz);
    o3 = sol ? AO_SOLID : 1;
  }
  const ao = (1 + (s1 ? AO_SOLID : 1) + (s2 ? AO_SOLID : 1) + o3) / 4;
  return BlockLight.brightness((lf + l1 + l2 + l3) / 4) * ao;
}

// Shade satu simpul blok yang lebih kecil dari satu sel (model Blockbench, chest, pintu), ala Minecraft Java:
// sisi yang menempel batas sel mengambil sel DI DEPANNYA, sisi yang berada di dalam sel (mis. atas slab) mengambil sel blok itu sendiri,
// lalu 4 sel di bidang sisi itu (depan, dua samping, diagonal) dipakai seperti blok penuh. Jadi blok kecil ikut gelap di dekat dinding/tanah.
// (cx, cy, cz) = sel blok; (px, py, pz) = posisi simpul relatif sel (0..1); (nx, ny, nz) = normal dunia.
// Normal yang tidak sejajar sumbu (model miring) memakai flat (cahaya rata sel).
export function vertexShade(grid, light, cx, cy, cz, px, py, pz, nx, ny, nz, flat) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  const a = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
  if ((a === 0 ? ax : a === 1 ? ay : az) < 0.9) return flat;
  const s = (a === 0 ? nx : a === 1 ? ny : nz) > 0 ? 1 : -1;
  const pa = a === 0 ? px : a === 1 ? py : pz, edge = s > 0 ? pa >= 1 - 1e-3 : pa <= 1e-3;
  const u = (a + 1) % 3, v = (a + 2) % 3;
  const pu = u === 0 ? px : u === 1 ? py : pz, pv = v === 0 ? px : v === 1 ? py : pz;
  const d = edge ? s : 0;
  return cornerAt(grid, light, cx + AXV[a * 3] * d, cy + AXV[a * 3 + 1] * d, cz + AXV[a * 3 + 2] * d, u, v, pu > 0.5 ? 1 : -1, pv > 0.5 ? 1 : -1);
}
