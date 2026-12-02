import { parseGeo } from "../geo-item/geo-faces.js";

// Model mob dari .geo.json Bedrock: tiap kelompok tulang (model.groups) jadi satu mesh yang koordinatnya relatif pivot kelompok
// (satuan blok, sumbu X dicerminkan seperti model pemain; menghadap -Z), supaya bisa diputar sendiri-sendiri oleh pose().
const QUAD = [0, 1, 2, 0, 2, 3];
const ORIGIN = [8, 8.16, 8];   // keluaran parseGeo = koordinat piksel Java dengan pusat 8,8,8 dan angkat 0,16

function meshOf(faces, pivot) {
  const pos = [], uv = [], nor = [];
  for (const f of faces) for (const i of QUAD) {
    const v = f.verts[i];
    pos.push((v[0] - ORIGIN[0] - pivot[0]) / 16, (v[1] - ORIGIN[1] - pivot[1]) / 16, (v[2] - ORIGIN[2] - pivot[2]) / 16);
    uv.push(f.uv[i][0], f.uv[i][1]);
    nor.push(f.n[0], f.n[1], f.n[2]);
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor) };
}

// Dewasa: { [kelompok]: { pivot: [x, y, z] (blok), mesh } }
export function buildGeoParts(geoJson, groups) {
  const g = geoJson["minecraft:geometry"][0], byName = new Map(g.bones.map(b => [b.name, b]));
  const out = {};
  for (const key of Object.keys(groups)) {
    const bones = groups[key].map(n => byName.get(n)).filter(Boolean).map(b => ({ ...b, parent: undefined }));
    if (!bones.length) continue;
    const pb = bones[0].pivot || [0, 0, 0], pivot = [-pb[0], pb[1], pb[2]];   // pivot dicerminkan seperti simpul
    const geo = { "minecraft:geometry": [{ description: g.description, bones }] };
    out[key] = { pivot: pivot.map(v => v / 16), mesh: meshOf(parseGeo(geo).faces, pivot) };
  }
  return out;
}

// Kotak dengan UV per sisi (piksel texture 16x16 anak ayam): rect = [u0, v0, u1, v1]
function box(out, x0, y0, z0, x1, y1, z1, r, tw = 16, th = 16) {
  const F = [
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], r.front],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], r.back],
    [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], r.right],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], r.left],
    [[0, 1, 0], [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], r.top],
    [[0, -1, 0], [[x1, y0, z1], [x0, y0, z1], [x0, y0, z0], [x1, y0, z0]], r.bottom]
  ];
  for (const [n, p, rc] of F) {
    const u0 = (rc[0] + 0.02) / tw, v0 = (rc[1] + 0.02) / th, u1 = (rc[2] - 0.02) / tw, v1 = (rc[3] - 0.02) / th;
    const uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    for (const i of QUAD) {
      out.pos.push(p[i][0] / 16, p[i][1] / 16, p[i][2] / 16);
      out.nor.push(n[0], n[1], n[2]);
      out.uv.push(uv[i][0], uv[i][1]);
    }
  }
}

const same = rc => ({ front: rc, back: rc, left: rc, right: rc, top: rc, bottom: rc });
const HEAD = { front: [4, 4, 8, 8], right: [8, 4, 12, 8], left: [0, 4, 4, 8], back: [12, 4, 16, 8], top: [4, 0, 8, 4], bottom: [4, 0, 8, 4] };

// Anak ayam (Minecraft): hanya satu kotak kuning 4x4x4 (kepala + badan jadi satu, texture baby 16x16 di (0,0) lengkap dengan mata) di atas
// dua kaki kecil (kolom oranye di (6,8)) dan paruh (piksel cokelat di (1,0)). Tanpa badan terpisah dan tanpa sayap. Pivot = pusat sambungan (piksel).
export function buildBabyParts() {
  const mk = (pivot, boxes) => {
    const o = { pos: [], uv: [], nor: [] };
    for (const b of boxes) box(o, b[0] - pivot[0], b[1] - pivot[1], b[2] - pivot[2], b[3] - pivot[0], b[4] - pivot[1], b[5] - pivot[2], b[6]);
    return { pivot: pivot.map(v => v / 16), mesh: { positions: new Float32Array(o.pos), uvs: new Float32Array(o.uv), normals: new Float32Array(o.nor) } };
  };
  const LEG = same([6, 8, 7, 10]), BEAK = same([1, 0, 2, 1]);
  return {
    head: mk([0, 4, 0], [[-2, 2, -2, 2, 6, 2, HEAD], [-1, 3, -3, 1, 4, -2, BEAK]]),
    leg0: mk([-1, 2, 0], [[-1.5, 0, -0.5, -0.5, 2, 0.5, LEG]]),
    leg1: mk([1, 2, 0], [[0.5, 0, -0.5, 1.5, 2, 0.5, LEG]])
  };
}
