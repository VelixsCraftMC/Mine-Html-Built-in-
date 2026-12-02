// Model Blockbench (format blok Java: elements[] dengan from/to, rotation, faces{uv, texture}) -> daftar sisi siap digambar.
// Titik tiap sisi = FaceInfo Minecraft (0 = (u0,v0), 1 = (u0,v1), 2 = (u1,v1), 3 = (u1,v0)), sama dengan parseChestModel.
// UV dalam ruang 0..16 (seperti ekspor Blockbench), jadi resolusi tekstur bebas. Banyak tekstur ("#0", "#1", ...) disusun
// horizontal dalam satu atlas model: slot i = tekstur ke-i. Rotasi elemen (satu sumbu) didukung.
const DEG = Math.PI / 180;
const FACES = {
  down: { n: [0, -1, 0], v: b => [[b[0], b[1], b[5]], [b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[1], b[5]]] },
  up: { n: [0, 1, 0], v: b => [[b[0], b[4], b[2]], [b[0], b[4], b[5]], [b[3], b[4], b[5]], [b[3], b[4], b[2]]] },
  north: { n: [0, 0, -1], v: b => [[b[3], b[4], b[2]], [b[3], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[4], b[2]]] },
  south: { n: [0, 0, 1], v: b => [[b[0], b[4], b[5]], [b[0], b[1], b[5]], [b[3], b[1], b[5]], [b[3], b[4], b[5]]] },
  west: { n: [-1, 0, 0], v: b => [[b[0], b[4], b[2]], [b[0], b[1], b[2]], [b[0], b[1], b[5]], [b[0], b[4], b[5]]] },
  east: { n: [1, 0, 0], v: b => [[b[3], b[4], b[5]], [b[3], b[1], b[5]], [b[3], b[1], b[2]], [b[3], b[4], b[2]]] }
};
const EPS = 0.02;   // fraksi piksel tekstur: UV digeser ke dalam agar tepi tidak meminjam tetangga di atlas

function turn(p, axis, a) {
  const c = Math.cos(a), s = Math.sin(a);
  if (axis === "x") return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
  if (axis === "y") return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

// Nama tekstur yang dipakai model: kunci "textures" selain "particle", urut kemunculan. "#0" -> kunci "0".
export function textureKeys(model) {
  return Object.keys(model.textures || {}).filter(k => k !== "particle");
}

// Mengembalikan { faces: [{ n, verts: [[x,y,z] px] x4, uv: [[u,v] di atlas 0..1] x4, slot }], bounds: [x0,y0,z0,x1,y1,z1] px, slots }
// texPx = ukuran tekstur (px) satu slot di atlas, hanya untuk inset UV
export function parseModelFaces(model, texPx = 16) {
  const keys = textureKeys(model), slots = Math.max(1, keys.length), faces = [];
  const b0 = [Infinity, Infinity, Infinity], b1 = [-Infinity, -Infinity, -Infinity];
  for (const el of model.elements || []) {
    if (!el.from || !el.to) continue;
    const b = [el.from[0], el.from[1], el.from[2], el.to[0], el.to[1], el.to[2]], r = el.rotation;
    const ang = r && r.angle ? r.angle * DEG : 0, org = (r && r.origin) || [8, 8, 8], axis = r && r.axis;
    for (const name of Object.keys(FACES)) {
      const f = el.faces && el.faces[name];
      if (!f) continue;
      const def = FACES[name], uv = f.uv || [0, 0, 16, 16];
      let ref = typeof f.texture === "string" ? f.texture.replace(/^#/, "") : keys[0];
      let slot = keys.indexOf(ref);
      if (slot < 0) slot = 0;
      const e = EPS * 16 / texPx;
      const su = uv[0] < uv[2] ? e : -e, sv = uv[1] < uv[3] ? e : -e;
      const u0 = uv[0] + su, u1 = uv[2] - su, v0 = uv[1] + sv, v1 = uv[3] - sv;
      const U = u => (slot + u / 16) / slots, V = v => v / 16;
      let verts = def.v(b), n = def.n.slice();
      if (ang && axis) {
        verts = verts.map(v => { const q = turn([v[0] - org[0], v[1] - org[1], v[2] - org[2]], axis, ang); return [q[0] + org[0], q[1] + org[1], q[2] + org[2]]; });
        n = turn(n, axis, ang).map(x => Math.round(x * 1e6) / 1e6);
      }
      for (const v of verts) for (let i = 0; i < 3; i++) { b0[i] = Math.min(b0[i], v[i]); b1[i] = Math.max(b1[i], v[i]); }
      faces.push({ n, verts, slot, uv: [[U(u0), V(v0)], [U(u0), V(v1)], [U(u1), V(v1)], [U(u1), V(v0)]] });
    }
  }
  const bounds = faces.length ? [b0[0], b0[1], b0[2], b1[0], b1[1], b1[2]] : [0, 0, 0, 16, 16, 16];
  return { faces, bounds, slots };
}
