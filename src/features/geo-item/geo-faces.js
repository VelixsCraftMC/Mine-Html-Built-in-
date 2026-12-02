// Model geometri Bedrock (.geo.json, hasil Blockbench) -> daftar sisi bergaya model blok Java (px, pusat 8,8,8).
// Dipakai item "geo_item" (mis. Orbital Railgun yang aslinya dirender GeckoLib).
//   - Sumbu X dicerminkan seperti GeckoLib / BoxBuilder.addBedrockCube; layout UV kotak sama dengan BoxBuilder.addBox.
//   - Urutan titik tiap sisi = FaceInfo Minecraft (kiri-atas, kiri-bawah, kanan-bawah, kanan-atas dari luar), sama dengan parseChestModel.
//   - Rotasi kubus / tulang (Euler Blockbench: X dulu, lalu Y, lalu Z) ikut dihitung, termasuk rantai induk tulang.
//   - GeckoLib menggeser model item 0,01 blok ke atas (translate 0.5, 0.51, 0.5): Y + 0,16 px.
const DEG = Math.PI / 180;
const LIFT = 0.16;
const EPS = 0.02;   // px; geser UV ke dalam agar tepi tidak meminjam piksel tetangga

// Rotasi vektor v (x, y, z) di sekeliling sumbu; sudut dalam radian, kaidah tangan kanan
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rotZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };

// Rotasi Bedrock (rx, ry, rz derajat) di ruang yang sudah dicerminkan X: sudut Y dan Z berbalik tanda. Urutan: X, Y, Z.
function spin(v, pivot, rot) {
  if (!rot || (!rot[0] && !rot[1] && !rot[2])) return v;
  let p = [v[0] - pivot[0], v[1] - pivot[1], v[2] - pivot[2]];
  p = rotX(p, rot[0] * DEG);
  p = rotY(p, -rot[1] * DEG);
  p = rotZ(p, -rot[2] * DEG);
  return [p[0] + pivot[0], p[1] + pivot[1], p[2] + pivot[2]];
}

// [normal, 4 titik (kiri-bawah, kanan-bawah, kanan-atas, kiri-atas dari luar), u, v, lebar, tinggi] -- BoxBuilder.addBox
function boxFaces(x0, y0, z0, x1, y1, z1, u, v, w, h, d) {
  return [
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], u + d, v + d, w, h],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], u + 2 * d + w, v + d, w, h],
    [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], u, v + d, d, h],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], u + d + w, v + d, d, h],
    [[0, 1, 0], [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], u + d, v, w, d],
    [[0, -1, 0], [[x1, y0, z1], [x0, y0, z1], [x0, y0, z0], [x1, y0, z0]], u + d + w, v, w, d]
  ];
}

// Rantai rotasi tulang dari tulang itu ke atas (induk): [{ pivot (sudah dicerminkan), rot }]
function boneChain(bone, byName) {
  const out = [];
  for (let b = bone, n = 0; b && n < 16; b = b.parent ? byName.get(b.parent) : null, n++) {
    if (b.rotation) out.push({ pivot: [-(b.pivot ? b.pivot[0] : 0), b.pivot ? b.pivot[1] : 0, b.pivot ? b.pivot[2] : 0], rot: b.rotation });
  }
  return out;
}

// geo = isi berkas .geo.json. Mengembalikan { faces: [{ n, verts (px Java) x4, uv (0..1) x4 }], texW, texH }
export function parseGeo(geo) {
  const g = geo["minecraft:geometry"] && geo["minecraft:geometry"][0];
  if (!g) throw new Error("minecraft:geometry tidak ada");
  const desc = g.description || {}, tw = desc.texture_width || 64, th = desc.texture_height || 64;
  const bones = g.bones || [], byName = new Map(bones.map(b => [b.name, b]));
  const faces = [];
  for (const bone of bones) {
    const chain = boneChain(bone, byName);
    for (const c of bone.cubes || []) {
      const inf = c.inflate || 0, [ox, oy, oz] = c.origin, [w, h, d] = c.size;
      const uv = c.uv || [0, 0];
      const list = boxFaces(-(ox + w + inf), oy - inf, oz - inf, -(ox - inf), oy + h + inf, oz + d + inf, uv[0], uv[1], w, h, d);
      const cpv = c.pivot ? [-c.pivot[0], c.pivot[1], c.pivot[2]] : [-(ox + w / 2), oy + h / 2, oz + d / 2];
      for (const [n, pts, fu, fv, fw, fh] of list) {
        if (!(fw > 0) || !(fh > 0)) continue;   // sisi tanpa luas (kubus pipih)
        const rot = (v, isVec) => {
          let p = isVec ? v : v.slice();
          const rotate = (q, pivot, r) => isVec ? spin(q, [0, 0, 0], r) : spin(q, pivot, r);
          p = rotate(p, cpv, c.rotation);
          for (const k of chain) p = rotate(p, k.pivot, k.rot);
          return p;
        };
        const p = pts.map(q => rot(q, false)), nn = rot(n, true);
        const u0 = fu / tw + EPS / tw, u1 = (fu + fw) / tw - EPS / tw, v0 = fv / th + EPS / th, v1 = (fv + fh) / th - EPS / th;
        faces.push({
          n: nn,
          verts: [p[3], p[0], p[1], p[2]].map(q => [q[0] + 8, q[1] + 8 + LIFT, q[2] + 8]),
          uv: [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]
        });
      }
    }
  }
  return { faces, texW: tw, texH: th };
}
