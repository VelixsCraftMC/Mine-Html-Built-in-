import { WorldConfig as W } from "./config.js";
import { BlockLight } from "./block-light.js";
import { pickRotation } from "./block-variant.js";
import { FACE_POS } from "./chunk-cull.js";
import { BlockTypes } from "./block-types.js";
import { FaceBuffer } from "./mesh-scratch.js";
import { cornerAt, cellLight } from "./vertex-ao.js";

const OPAQUE = BlockTypes.opaque; // 0 = tidak menutup sisi tetangga (chest: lebih kecil dari satu sel)
const CULL_SAME = BlockTypes.cullSame; // 1 = sisi di antara dua blok sama dibuang (kaca); jenis render dari assets/render/index.json

// Tiap sisi: normal, tetangga yang diperiksa, 4 sudut [x, y, z] relatif blok, kunci tile.
const FACES = [
  { n: [0, 1, 0], k: "top", c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
  { n: [0, -1, 0], k: "bottom", c: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] },
  { n: [1, 0, 0], k: "side", c: [[1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1]] },
  { n: [-1, 0, 0], k: "side", c: [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 0]] },
  { n: [0, 0, 1], k: "side", c: [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, -1], k: "side", c: [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]] }
];
const QUAD = [0, 1, 2, 0, 2, 3];
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]]; // pilih u0/u1, v0/v1 dari rect
const NA = FACES.map(f => (f.n[0] !== 0 ? 0 : f.n[1] !== 0 ? 1 : 2)); // sumbu normal tiap sisi

// Sisi bawah lapisan dasar (menghadap void): sel di bawah dunia berlevel cahaya 0 sehingga tanpa penanganan khusus hampir
// hitam. Dipakai shade tetap W.voidShade (dikali faktor sisi-bawah 0.5 di shader blok) = gelap sedang, tanpa AO.
const VOID_SHADE = W.voidShade;

// Shade satu sudut sisi f (sudut q) blok (x, y, z): cahaya rata-rata 4 sel x ambient occlusion (lihat vertex-ao.js).
// Sumbu singgung sisi = dua sumbu selain normalnya (u, v); tanda sudut = sudut 0/1 -> -1/+1.
function cornerShade(grid, light, x, y, z, f, q) {
  const n = FACES[f].n, c = FACES[f].c[q], na = NA[f], u = (na + 1) % 3, v = (na + 2) % 3;
  return cornerAt(grid, light, x + n[0], y + n[1], z + n[2], u, v, c[u] * 2 - 1, c[v] * 2 - 1);
}

// Hasil pembangunan chunk. Objek ini DIPAKAI ULANG: isinya hanya sah sampai buildChunkMesh berikutnya, jadi harus
// langsung diunggah ke GPU (ChunkGpu.upload). Satu FaceBuffer per arah sisi (urutan FACES) agar sisi yang membelakangi
// kamera bisa dilewati saat menggambar (lihat chunk-cull).
const OUT = {
  faces: FACES.map(() => new FaceBuffer()),
  planes: new Float32Array(6),   // koordinat bidang terdekat tiap arah
  box: [0, 0, 0, 0, 0, 0],       // AABB chunk
  quads: 0
};
const sh = [0, 0, 0, 0];

// Membangun mesh satu chunk (cx, cz) dengan membuang sisi yang tertutup tetangga (chunk tetangga yang belum ada dibaca virtual).
// Tiap sudut mendapat shade = cahaya langit (rata-rata 4 sel) x ambient occlusion, ala smooth lighting Minecraft.
// tiles[numId] -> { top, side, bottom } rect atlas. lod 1 = LOW POLY (jauh): shade datar satu nilai per sisi (tanpa AO dan
// rata-rata 4 sel), sisi bawah dibuang (kecuali lapisan dasar), blok non-solid dilewati. Mengembalikan OUT, atau null bila chunk kosong.
export function buildChunkMesh(grid, light, tiles, cx, cz, lod = 0) {
  const chunk = grid.chunkAt(cx, cz);
  if (!chunk) return null;
  const G = OUT.faces, planes = OUT.planes;
  for (let f = 0; f < 6; f++) { G[f].reset(); planes[f] = FACE_POS[f] ? Infinity : -Infinity; }
  const x0 = cx * W.chunk, z0 = cz * W.chunk;
  let yMax = W.minY - 1; // blok tertinggi di chunk; di atasnya hanya udara, tidak perlu dipindai
  for (let i = 0; i < chunk.top.length; i++) if (chunk.top[i] > yMax) yMax = chunk.top[i];
  for (let y = W.minY; y <= yMax; y++) {
    for (let z = z0; z < z0 + W.chunk; z++) {
      for (let x = x0; x < x0 + W.chunk; x++) {
        const id = grid.get(x, y, z);
        if (id === 0) continue;
        const tile = tiles[id];
        if (!tile || tile.skip || (lod && tile.lodSkip)) continue;
        // Blok dengan banyak varian (grass block): putaran Y acak per posisi. Memutar model = memutar UV sisi atas
        // dan bawah; sisi samping memakai satu tekstur yang sama sehingga tampak tetap.
        const spin = tile.rots ? pickRotation(tile.rots, x, y, z) : 0;
        for (let f = 0; f < 6; f++) {
          const face = FACES[f], n = face.n, nx = n[0], ny = n[1], nz = n[2];
          const nb = grid.get(x + nx, y + ny, z + nz);
          if (nb !== 0 && (OPAQUE[nb] || (nb === id && CULL_SAME[id]))) continue;
          if (lod && f === 1 && y > W.minY) continue;   // low poly: sisi bawah hampir tak pernah terlihat
          // Sisi bawah lapisan dasar (dekat void) tetap dibuat: bila kamera di bawahnya ia terlihat; bila di atas, chunk-cull melewatinya
          const r = tile[face.k], g = G[f];
          const pl = (f < 2 ? y : f < 4 ? x : z) + (FACE_POS[f] ? 1 : 0); // koordinat bidang sisi ini
          planes[f] = FACE_POS[f] ? Math.min(planes[f], pl) : Math.max(planes[f], pl);
          const open = f === 1 && y === W.minY;
          if (lod || !W.smoothLighting || tile.ao === false) { const s0 = open ? VOID_SHADE : BlockLight.brightness(cellLight(grid, light, x + nx, y + ny, z + nz)); sh[0] = sh[1] = sh[2] = sh[3] = s0; }
          else for (let q = 0; q < 4; q++) sh[q] = open ? VOID_SHADE : cornerShade(grid, light, x, y, z, f, q);
          // Diagonal dipilih agar gradasi AO tidak patah (anisotropi): pecah di sudut yang lebih gelap.
          // Diagonal terbalik = urutan simpul diputar satu (1,2,3,0) dengan pola index tetap 0,1,2,0,2,3.
          const rot = sh[0] + sh[2] > sh[1] + sh[3] ? 0 : 1;
          g.room();
          for (let k = 0; k < 4; k++) {
            const q = (k + rot) & 3, c = face.c[q], uv = UV[f < 2 ? (q + spin) & 3 : q];
            g.put(k, x + c[0], y + c[1], z + c[2], uv[0] ? r[2] : r[0], uv[1] ? r[3] : r[1], nx, ny, nz, sh[q]);
          }
          g.commit();
        }
      }
    }
  }
  let total = 0;
  for (let f = 0; f < 6; f++) total += G[f].quads;
  if (total === 0) return null;
  OUT.quads = total;
  const b = OUT.box;
  b[0] = x0; b[1] = W.minY; b[2] = z0; b[3] = x0 + W.chunk; b[4] = yMax + 1; b[5] = z0 + W.chunk;
  return OUT;
}

// Kubus sisi 1 berpusat di origin (untuk blok yang dipegang). tile = { top, side, bottom }.
export function buildCubeMesh(tile) {
  const pos = [], uv = [], nor = [];
  for (const face of FACES) {
    const r = tile[face.k], n = face.n;
    for (let i = 0; i < 6; i++) {
      const q = QUAD[i], c = face.c[q];
      pos.push(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5);
      uv.push(UV[q][0] ? r[2] : r[0], UV[q][1] ? r[3] : r[1]);
      nor.push(n[0], n[1], n[2]);
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor), shades: new Float32Array(pos.length / 3).fill(1) };
}
