import { FACES } from "../door/door-geo.js";
import { MIRROR_X } from "./stair-config.js";

const EPS = 0.02;   // px; geser UV ke dalam agar tepi tidak meminjam piksel tetangga
const clean = v => Math.round(v * 1e5) / 1e5;
// Sisi atas/bawah: UV stairs.geo.json bertambah searah +X (u) dan +Z (v, atas) / -Z (v, bawah) di ruang geo, sehingga seperempat bersebelahan
// menyambung. Berbeda dari FACES milik pintu, jadi urutan titiknya (kiri-atas, kiri-bawah, kanan-bawah, kanan-atas) ditulis di sini.
const FLAT = {
  up: b => [[b[0], b[4], b[2]], [b[0], b[4], b[5]], [b[3], b[4], b[5]], [b[3], b[4], b[2]]],
  down: b => [[b[0], b[1], b[5]], [b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[1], b[5]]]
};
const bit = (qy, qz, qx) => qy * 4 + qz * 2 + qx;   // indeks seperempat di topeng 8 bit: lapis (0 bawah, 1 atas), z (0 utara, 1 selatan), x (0 barat, 1 timur)

// stairs.geo.json (8 kubus 8x8x8, UV per sisi) -> { namaTulang: { bit, faces } }. Tiap sisi: { n (normal dunia), verts (px sel 0..16, berlawanan
// arah jarum jam dari luar), uv (0..1, 4 titik, urutan sama dengan verts) }.
// UV Bedrock: sudut kiri-atas sisi dilihat dari luar di ruang geo; setelah X dicerminkan urutan titik dibalik supaya tetap berlawanan arah jarum jam.
export function parseStairGeo(json, tex = 16) {
  const out = {};
  for (const bone of json["minecraft:geometry"][0].bones) {
    const cube = bone.cubes[0], o = cube.origin, s = cube.size, b = [o[0], o[1], o[2], o[0] + s[0], o[1] + s[1], o[2] + s[2]];
    const wx = MIRROR_X ? 8 - (o[0] + s[0] / 2) : 8 + o[0] + s[0] / 2;   // pusat kubus di px sel
    const qx = wx > 8 ? 1 : 0, qz = o[2] + s[2] / 2 > 0 ? 1 : 0, qy = o[1] >= 8 ? 1 : 0, faces = [];
    for (const name of Object.keys(FACES)) {
      const f = cube.uv[name], def = FACES[name], [u, v] = f.uv, [w, h] = f.uv_size;
      const sx = MIRROR_X ? -1 : 1;
      let verts = (FLAT[name] || def.v)(b).map(p => [clean(MIRROR_X ? 8 - p[0] : 8 + p[0]), p[1], clean(p[2] + 8)]);
      let uv = [[u + EPS, v + EPS], [u + EPS, v + h - EPS], [u + w - EPS, v + h - EPS], [u + w - EPS, v + EPS]].map(p => [p[0] / tex, p[1] / tex]);
      if (MIRROR_X) { verts = verts.reverse(); uv = uv.reverse(); }
      faces.push({ n: [def.n[0] * sx, def.n[1], def.n[2]], verts, uv });
    }
    out[bone.name] = { bit: bit(qy, qz, qx), faces };
  }
  return out;
}

// Topeng seperempat yang terisi untuk bentuk tertentu: lempeng penuh (4 seperempat) di lapis half + seperempat anak tangga di lapis lawannya
export function maskOf(geo, half, quarters) {
  let m = 0;
  for (const [name, bone] of Object.entries(geo)) {
    const top = name.endsWith("_top"), slab = half === 1 ? top : !top, step = !slab && quarters.some(q => name.startsWith(q + "_"));
    if (slab || step) m |= 1 << bone.bit;
  }
  return m;
}

// Seperempat tetangga di balik sisi bernormal q = [dx, dy, dz] ada di dalam sel dan terisi? (sisi itu tidak terlihat)
export function coveredInside(mask, bitIndex, q) {
  const x = (bitIndex & 1) + q[0], z = ((bitIndex >> 1) & 1) + q[2], y = (bitIndex >> 2) + q[1];
  return x >= 0 && x <= 1 && z >= 0 && z <= 1 && y >= 0 && y <= 1 && (mask >> bit(y, z, x) & 1) === 1;
}

// Sisi yang menempel batas sel (tetangga di luar sel)?
export function onBoundary(bitIndex, q) {
  const x = (bitIndex & 1) + q[0], z = ((bitIndex >> 1) & 1) + q[2], y = (bitIndex >> 2) + q[1];
  return x < 0 || x > 1 || z < 0 || z > 1 || y < 0 || y > 1;
}
