// Model geometri Bedrock (door.geo.json) -> sisi siap digambar. Koordinat file berpusat di (0, 0, 0) pada X/Z; keluaran = px relatif sel (0..16).
// UV per sisi mengikuti Bedrock: uv = sudut kiri-atas sisi dilihat dari LUAR, uv_size boleh negatif (cermin).
// Sudut tiap sisi berurutan kiri-atas, kiri-bawah, kanan-bawah, kanan-atas (berlawanan arah jarum jam dari luar), UV (u0,v0) (u0,v1) (u1,v1) (u1,v0).
export const FACES = {
  north: { n: [0, 0, -1], v: b => [[b[3], b[4], b[2]], [b[3], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[4], b[2]]] },
  south: { n: [0, 0, 1], v: b => [[b[0], b[4], b[5]], [b[0], b[1], b[5]], [b[3], b[1], b[5]], [b[3], b[4], b[5]]] },
  east: { n: [1, 0, 0], v: b => [[b[3], b[4], b[5]], [b[3], b[1], b[5]], [b[3], b[1], b[2]], [b[3], b[4], b[2]]] },
  west: { n: [-1, 0, 0], v: b => [[b[0], b[4], b[2]], [b[0], b[1], b[2]], [b[0], b[1], b[5]], [b[0], b[4], b[5]]] },
  up: { n: [0, 1, 0], v: b => [[b[3], b[4], b[5]], [b[3], b[4], b[2]], [b[0], b[4], b[2]], [b[0], b[4], b[5]]] },
  down: { n: [0, -1, 0], v: b => [[b[3], b[1], b[2]], [b[3], b[1], b[5]], [b[0], b[1], b[5]], [b[0], b[1], b[2]]] }
};
const EPS = 0.02;   // px; menggeser UV ke dalam agar tepi tidak meminjam piksel tetangga di atlas
const clean = v => Math.round(v * 1e5) / 1e5;

// Mengembalikan { namaTulang: [{ n, verts, uv: [u,v] x4 dalam px tekstur }] }. Rotasi tulang: sumbu Y saja (cukup untuk pintu).
export function parseDoorGeo(json) {
  const bones = json["minecraft:geometry"][0].bones, out = {};
  for (const bone of bones) {
    const th = ((bone.rotation && bone.rotation[1]) || 0) * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th);
    const pv = bone.pivot || [0, 0, 0], faces = [];
    const turn = (x, z) => [pv[0] + (x - pv[0]) * ca + (z - pv[2]) * sa, pv[2] - (x - pv[0]) * sa + (z - pv[2]) * ca];
    for (const cube of bone.cubes || []) {
      const o = cube.origin, s = cube.size, b = [o[0], o[1], o[2], o[0] + s[0], o[1] + s[1], o[2] + s[2]];
      for (const name of Object.keys(FACES)) {
        const f = cube.uv && cube.uv[name];
        if (!f) continue;
        const def = FACES[name];
        const [u, v] = f.uv, [w, h] = f.uv_size;
        const nz = turn(def.n[0] + pv[0], def.n[2] + pv[2]);   // normal diputar tanpa pivot
        faces.push({
          n: [clean(nz[0] - pv[0]), def.n[1], clean(nz[1] - pv[2])],
          verts: def.v(b).map(p => { const r = turn(p[0], p[2]); return [clean(r[0] + 8), p[1], clean(r[1] + 8)]; }),
          uv: [[u, v], [u, v + h], [u + w, v + h], [u + w, v]]
        });
      }
    }
    out[bone.name] = faces;
  }
  return out;
}

// Tekstur door_wood_* menggambar engsel di kolom kiri (u = 0) dan gagang di kanan, sedangkan geometri membuka ke sisi engsel
// bone yang dipilih: U dicerminkan supaya engsel pada tekstur jatuh di sisi engsel sebenarnya (pintu ganda: engsel di luar, gagang di tengah).
const MIRROR_U = true;

// Menempatkan UV px ke atlas horizontal: slot ke-slot dari slots tekstur berukuran tex x tex
export function bakeFaces(faces, slot, slots, tex = 16) {
  return faces.map(f0 => {
    const f = MIRROR_U ? { ...f0, uv: f0.uv.map(p => [tex - p[0], p[1]]) } : f0;
    const [a, , c] = f.uv, su = c[0] >= a[0] ? EPS : -EPS, sv = c[1] >= a[1] ? EPS : -EPS;
    const U = u => (slot * tex + u) / (slots * tex), V = v => v / tex;
    const u0 = a[0] + su, u1 = c[0] - su, v0 = a[1] + sv, v1 = c[1] - sv;
    return { n: f.n, verts: f.verts, uv: [[U(u0), V(v0)], [U(u0), V(v1)], [U(u1), V(v1)], [U(u1), V(v0)]] };
  });
}
