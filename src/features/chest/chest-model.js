// Model chest (format model blok Java, hasil Blockbench) -> daftar sisi siap digambar.
// Urutan titik tiap sisi dan pemetaan UV sama dengan FaceInfo/BlockFaceUV Minecraft: titik 0 = (u0,v0), 1 = (u0,v1), 2 = (u1,v1), 3 = (u1,v0).
// Elemen di dalam grup bernama "top" adalah tutup (berputar di engsel = origin grup itu); sisanya badan.
const FACES = {
  down: { n: [0, -1, 0], v: b => [[b[0], b[1], b[5]], [b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[1], b[5]]] },
  up: { n: [0, 1, 0], v: b => [[b[0], b[4], b[2]], [b[0], b[4], b[5]], [b[3], b[4], b[5]], [b[3], b[4], b[2]]] },
  north: { n: [0, 0, -1], v: b => [[b[3], b[4], b[2]], [b[3], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[4], b[2]]] },
  south: { n: [0, 0, 1], v: b => [[b[0], b[4], b[5]], [b[0], b[1], b[5]], [b[3], b[1], b[5]], [b[3], b[4], b[5]]] },
  west: { n: [-1, 0, 0], v: b => [[b[0], b[4], b[2]], [b[0], b[1], b[2]], [b[0], b[1], b[5]], [b[0], b[4], b[5]]] },
  east: { n: [1, 0, 0], v: b => [[b[3], b[4], b[5]], [b[3], b[1], b[5]], [b[3], b[1], b[2]], [b[3], b[4], b[2]]] }
};
const EPS = 0.02;   // piksel; menggeser UV ke dalam agar tepi tidak meminjam piksel tetangga di atlas

// Mengumpulkan indeks elemen yang berada di bawah grup "top" (tutup)
function lidElements(groups, inLid, set, pivot) {
  for (const g of groups || []) {
    if (typeof g === "number") { if (inLid) set.add(g); continue; }
    const lid = inLid || g.name === "top";
    if (lid && !inLid && g.origin) { pivot[0] = g.origin[0]; pivot[1] = g.origin[1]; pivot[2] = g.origin[2]; }
    lidElements(g.children, lid, set, pivot);
  }
}

// model: json model; slot/slots: indeks tekstur ini di atlas horizontal; texW/texH: ukuran satu tekstur (px)
// Mengembalikan { faces: [{ n, lid, verts: [[x,y,z] px] x4, uv: [[u,v] 0..1 di atlas] x4 }], pivot }
export function parseChestModel(model, slot, slots, texW, texH) {
  const lid = new Set(), pivot = [8, 9, 15];
  lidElements(model.groups, false, lid, pivot);
  const faces = [];
  (model.elements || []).forEach((el, idx) => {
    const b = [el.from[0], el.from[1], el.from[2], el.to[0], el.to[1], el.to[2]];
    for (const name of Object.keys(FACES)) {
      const f = el.faces && el.faces[name];
      if (!f) continue;
      const def = FACES[name], uv = f.uv || [0, 0, 16, 16];
      const px = v => (v * texW) / 16, py = v => (v * texH) / 16;
      let u0 = px(uv[0]), u1 = px(uv[2]), v0 = py(uv[1]), v1 = py(uv[3]);
      const su = u0 < u1 ? EPS : -EPS, sv = v0 < v1 ? EPS : -EPS;   // geser ke dalam, arah dari urutan asli
      u0 += su; u1 -= su; v0 += sv; v1 -= sv;
      const U = u => (slot * texW + u) / (slots * texW), V = v => v / texH;
      faces.push({
        n: def.n, lid: lid.has(idx), verts: def.v(b),
        uv: [[U(u0), V(v0)], [U(u0), V(v1)], [U(u1), V(v1)], [U(u1), V(v0)]]
      });
    }
  });
  return { faces, pivot };
}
