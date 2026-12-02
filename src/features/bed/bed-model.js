// Model bed (format geometry Bedrock hasil Blockbench: red_bed.geo.json, dua geometri: *_head dan *_foot) -> daftar sisi siap digambar.
// Hasil: { faces: [{ n, verts: [[x,y,z] px] x4, uv: [[u,v] 0..1 di atlas] x4 }] } dalam ruang sel (0..16 px), bed menghadap UTARA:
// bagian head di sel utara (headboard di sisi z = 0), bagian foot di sel selatan. Rotasi sesuai arah dilakukan renderer.
//
// Urutan titik tiap sisi = FaceInfo Minecraft seperti chest-model.js: titik 0 = (u0,v0), 1 = (u0,v1), 2 = (u1,v1), 3 = (u1,v0),
// berlawanan jarum jam bila dilihat dari luar. Pemetaan UV per sisi Bedrock (uv, uv_size, uv_rotation):
//   sisi samping : asal = pojok kiri-ATAS dilihat dari luar (north: timur-atas, east: selatan-atas, south: barat-atas, west: utara-atas)
//   up           : asal = pojok tenggara, sumbu u ke barat, sumbu v ke utara (tekstur lembar kasur tegak, utara = atas gambar)
//   down         : asal = pojok timur laut, sumbu u ke barat, sumbu v ke selatan
//   uv_size negatif = dibalik; uv_rotation searah jarum jam (90/180/270) pada sisi samping.
// Kubus ber-rotation (kaki bagian foot) diputar sebagai benda tegar mengelilingi pivotnya.
const EPS = 0.02;   // piksel; menggeser UV ke dalam agar tepi tidak meminjam piksel tetangga di atlas

// Titik sisi: (a, b) = koordinat sisi 0..1 (a ke kanan, b ke bawah, dilihat dari luar). Mengembalikan [x, y, z] (px).
const CORNER = {
  north: (c, a, b) => [c.x1 - a * c.dx, c.y1 - b * c.dy, c.z0],
  south: (c, a, b) => [c.x0 + a * c.dx, c.y1 - b * c.dy, c.z1],
  east: (c, a, b) => [c.x1, c.y1 - b * c.dy, c.z1 - a * c.dz],
  west: (c, a, b) => [c.x0, c.y1 - b * c.dy, c.z0 + a * c.dz],
  up: (c, a, b) => [c.x1 - a * c.dx, c.y1, c.z1 - b * c.dz],
  down: (c, a, b) => [c.x1 - a * c.dx, c.y0, c.z0 + b * c.dz]
};
const NORMAL = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
const CORNERS = [[0, 0], [0, 1], [1, 1], [1, 0]];

// Koordinat sisi (a, b) -> koordinat di dalam wilayah uv (ra, rb) menurut uv_rotation (searah jarum jam)
function rotateUv(rot, a, b) {
  return rot === 90 ? [b, 1 - a] : rot === 180 ? [1 - a, 1 - b] : rot === 270 ? [1 - b, a] : [a, b];
}

// Memutar titik (x, y, z) sebesar deg derajat di sumbu Y (konvensi three.js / Blockbench) mengelilingi pivot
function spinY(p, deg, pivot) {
  if (!deg) return p;
  const r = deg * Math.PI / 180, c = Math.round(Math.cos(r) * 1e6) / 1e6, s = Math.round(Math.sin(r) * 1e6) / 1e6;
  const x = p[0] - pivot[0], z = p[2] - pivot[2];
  return [pivot[0] + x * c + z * s, p[1], pivot[2] - x * s + z * c];
}

// geo: satu entri "minecraft:geometry"; slot / slots: indeks tekstur ini di atlas horizontal; texW/texH: ukuran satu tekstur (px)
export function parseBedGeometry(geo, slot, slots, texW, texH, offset = [0, 0, 0]) {
  const faces = [];
  for (const bone of geo.bones || []) {
    for (const cube of bone.cubes || []) {
      const o = cube.origin, s = cube.size;
      const c = { x0: o[0] + 8, y0: o[1], z0: o[2] + 8, x1: o[0] + s[0] + 8, y1: o[1] + s[1], z1: o[2] + s[2] + 8, dx: s[0], dy: s[1], dz: s[2] };
      const spin = cube.rotation && cube.rotation[1] ? cube.rotation[1] : 0;
      const pivot = cube.pivot ? [cube.pivot[0] + 8, cube.pivot[1], cube.pivot[2] + 8] : [0, 0, 0];
      for (const name of Object.keys(NORMAL)) {
        const f = cube.uv && cube.uv[name];
        if (!f) continue;
        const u0 = f.uv[0], v0 = f.uv[1], su = f.uv_size[0], sv = f.uv_size[1], rot = f.uv_rotation || 0;
        const verts = [], uv = [];
        for (const [a, b] of CORNERS) {
          const p = spinY(CORNER[name](c, a, b), spin, pivot);
          verts.push([p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]]);
          const [ra, rb] = rotateUv(rot, a, b);
          let tu = u0 + ra * su, tv = v0 + rb * sv;
          // menggeser ke dalam: arah sesuai tanda ukuran wilayah (sampel di tepi wilayah dijepit sedikit ke tengah)
          tu += ra === 0 ? (su > 0 ? EPS : -EPS) : (su > 0 ? -EPS : EPS);
          tv += rb === 0 ? (sv > 0 ? EPS : -EPS) : (sv > 0 ? -EPS : EPS);
          uv.push([(slot * texW + tu) / (slots * texW), tv / texH]);
        }
        const nn = NORMAL[name], np = spinY(nn, spin, [0, 0, 0]);
        faces.push({ n: [np[0] + 0, np[1], np[2] + 0].map(v => Math.round(v)), verts, uv });
      }
    }
  }
  return { faces };
}

// Seluruh isi berkas geo -> { head, foot } (sisi per bagian). Geometri dikenali dari akhiran identifier (_head / _foot).
export function parseBedModel(model, slot, slots, texW, texH) {
  const out = { head: { faces: [] }, foot: { faces: [] } };
  for (const g of model["minecraft:geometry"] || []) {
    const id = g.description && g.description.identifier || "";
    const part = id.endsWith("_head") ? "head" : id.endsWith("_foot") ? "foot" : null;
    if (part) out[part] = parseBedGeometry(g, slot, slots, texW, texH);
  }
  return out;
}

// Bed utuh (dua sel) untuk item: head di z 0..16 (utara), foot di z 16..32 (selatan). Hasil dalam px, pusat bed = (8, 4.5, 16).
export function parseBedWhole(model, slot, slots, texW, texH) {
  const faces = [];
  for (const g of model["minecraft:geometry"] || []) {
    const id = g.description && g.description.identifier || "";
    if (id.endsWith("_head")) faces.push(...parseBedGeometry(g, slot, slots, texW, texH, [0, 0, 0]).faces);
    else if (id.endsWith("_foot")) faces.push(...parseBedGeometry(g, slot, slots, texW, texH, [0, 0, 16]).faces);
  }
  return { faces };
}

const QUAD = [0, 1, 2, 0, 2, 3];
const rotX = (k, a, b) => (k === 0 ? a : k === 1 ? -b : k === 2 ? -a : b);   // sama dengan chest-config.js (putar searah jarum jam, dilihat dari atas)
const rotZ = (k, a, b) => (k === 0 ? b : k === 1 ? a : k === 2 ? -b : -a);

// Sisi satu bagian (foot / head) diputar sesuai arah bed (k x 90 derajat searah jarum jam mengelilingi pusat sel) lalu diubah jadi
// larik segitiga siap unggah: posisi relatif sel (satuan blok), uv atlas, normal dunia. Dibuat sekali per (bagian, arah), dipakai ulang tiap frame.
export function buildBedTemplate(faces, k) {
  const n = faces.length * 6, P = new Float32Array(n * 3), U = new Float32Array(n * 2), N = new Float32Array(n * 3);
  let i = 0;
  for (const f of faces) {
    const nx = rotX(k, f.n[0], f.n[2]), nz = rotZ(k, f.n[0], f.n[2]);
    for (let q = 0; q < 6; q++) {
      const v = f.verts[QUAD[q]], uv = f.uv[QUAD[q]], rx = v[0] - 8, rz = v[2] - 8;
      P[i * 3] = (8 + rotX(k, rx, rz)) / 16; P[i * 3 + 1] = v[1] / 16; P[i * 3 + 2] = (8 + rotZ(k, rx, rz)) / 16;
      U[i * 2] = uv[0]; U[i * 2 + 1] = uv[1];
      N[i * 3] = nx; N[i * 3 + 1] = f.n[1]; N[i * 3 + 2] = nz;
      i++;
    }
  }
  return { P, U, N, count: n };
}
