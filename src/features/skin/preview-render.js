// Penggambar pratinjau karakter 3D lewat perangkat lunak (tanpa WebGL): kotak-kotak model pemain diproyeksikan ortografis,
// tiap sisi digambar sebagai jajar genjang bertekstur (sampel terdekat, tajam seperti Minecraft) dengan z-buffer.
// Murni hitung-hitungan atas array piksel RGBA, jadi tidak butuh DOM dan dapat diuji di Node.
//
// Ruang model (satuan piksel skin): karakter menghadap +Z (ke arah kamera pada yaw 0), +Y ke atas, kaki di y = 0.
// "Right" karakter berada di -X (kiri layar saat dilihat dari depan).
const DEG = Math.PI / 180;
const LIGHT = (() => { const v = [0.3, 0.6, 0.75], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
const EPS = 1e-4;
const CAPE_TILT = 6 * DEG;   // jubah diam menggantung miring 6 derajat, seperti di permainan

// Bagian badan: [x0, x1, y0, y1, z0, z1, u, v, w, h, d, inflate]. Lengan bergantung pada tipe (wide 4 px / slim 3 px).
// Lapisan dasar digambar dulu, lalu lapisan luar (topi, jaket, lengan baju, celana) yang sedikit lebih besar.
function parts(slim) {
  const aw = slim ? 3 : 4;
  const base = [
    [-4, 4, 24, 32, -4, 4, 0, 0, 8, 8, 8, 0],            // kepala
    [-4, 4, 12, 24, -2, 2, 16, 16, 8, 12, 4, 0],         // badan
    [-4 - aw, -4, 12, 24, -2, 2, 40, 16, aw, 12, 4, 0],  // lengan kanan
    [4, 4 + aw, 12, 24, -2, 2, 32, 48, aw, 12, 4, 0],    // lengan kiri
    [-4, 0, 0, 12, -2, 2, 0, 16, 4, 12, 4, 0],           // kaki kanan
    [0, 4, 0, 12, -2, 2, 16, 48, 4, 12, 4, 0]            // kaki kiri
  ];
  const overlay = [
    [-4, 4, 24, 32, -4, 4, 32, 0, 8, 8, 8, 0.5],
    [-4, 4, 12, 24, -2, 2, 16, 32, 8, 12, 4, 0.25],
    [-4 - aw, -4, 12, 24, -2, 2, 40, 32, aw, 12, 4, 0.25],
    [4, 4 + aw, 12, 24, -2, 2, 48, 48, aw, 12, 4, 0.25],
    [-4, 0, 0, 12, -2, 2, 0, 32, 4, 12, 4, 0.25],
    [0, 4, 0, 12, -2, 2, 0, 48, 4, 12, 4, 0.25]
  ];
  return { base, overlay };
}

// Enam sisi sebuah kotak: [normal, sudut kiri-atas tekstur, sudut u, sudut v, wilayah UV (u, v, lebar, tinggi)]
function faces(b) {
  const [x0, x1, y0, y1, z0, z1, u, v, w, h, d] = b;
  return [
    [[0, 0, 1], [x0, y1, z1], [x1, y1, z1], [x0, y0, z1], u + d, v + d, w, h],
    [[0, 0, -1], [x1, y1, z0], [x0, y1, z0], [x1, y0, z0], u + 2 * d + w, v + d, w, h],
    [[-1, 0, 0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z0], u, v + d, d, h],
    [[1, 0, 0], [x1, y1, z1], [x1, y1, z0], [x1, y0, z1], u + d + w, v + d, d, h],
    [[0, 1, 0], [x0, y1, z0], [x1, y1, z0], [x0, y1, z1], u + d, v, w, d],
    [[0, -1, 0], [x0, y0, z1], [x1, y0, z1], [x0, y0, z0], u + d + w, v, w, d]
  ];
}

function inflated(b) {
  const f = b[11];
  return [b[0] - f, b[1] + f, b[2] - f, b[3] + f, b[4] - f, b[5] + f, b[6], b[7], b[8], b[9], b[10]];
}

// out: { data: Uint8ClampedArray RGBA, width, height } (dikosongkan dulu); skin/cape: { data, width, height } RGBA.
// opt: { slim, yaw (derajat), pitch (derajat), parts: { hat, jacket, rightSleeve, leftSleeve, rightPants, leftPants } (false = sembunyi) }. cape boleh null.
export function renderPreview(out, skin, cape, opt = {}) {
  const W = out.width, H = out.height, px = out.data;
  px.fill(0);
  if (!skin || !skin.width) return;
  const depth = new Float32Array(W * H).fill(-1e9);
  const yaw = (opt.yaw || 0) * DEG, pitch = (opt.pitch === undefined ? 8 : opt.pitch) * DEG;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const scale = Math.min(H / 37, W / 21);
  const ox = W / 2, oy = H / 2;

  // titik model -> [layarX, layarY, kedalaman]; kamera di +Z (kedalaman lebih besar = lebih dekat)
  const project = p => {
    const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1] - 16;
    const y2 = y * cp - z * sp, z2 = y * sp + z * cp;
    return [ox + x * scale, oy - y2 * scale, z2];
  };
  const turn = n => {
    const x = n[0] * cy + n[2] * sy, z = -n[0] * sy + n[2] * cy;
    return [x, n[1] * cp - z * sp, n[1] * sp + z * cp];
  };

  const set = parts(!!opt.slim);
  const draw = (box, tex, kind, xf) => {
    const fx = tex.width / 64, fy = tex.height / (tex.cape ? 32 : 64);
    for (const f of faces(box)) {
      let n = f[0], p0 = f[1], pu = f[2], pv = f[3];
      if (xf) { n = xf.n(n); p0 = xf.p(p0); pu = xf.p(pu); pv = xf.p(pv); }
      const nv = turn(n);
      if (nv[2] <= 0) continue;   // sisi membelakangi kamera
      const q0 = project(p0), qu = project(pu), qv = project(pv);
      const ax = qu[0] - q0[0], ay = qu[1] - q0[1], bx = qv[0] - q0[0], by = qv[1] - q0[1];
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-6) continue;
      const shade = 0.65 + 0.35 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
      const qd = [qu[0] + bx, qu[1] + by];
      const minX = Math.max(0, Math.floor(Math.min(q0[0], qu[0], qv[0], qd[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(q0[0], qu[0], qv[0], qd[0])));
      const minY = Math.max(0, Math.floor(Math.min(q0[1], qu[1], qv[1], qd[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(q0[1], qu[1], qv[1], qd[1])));
      const dza = qu[2] - q0[2], dzb = qv[2] - q0[2];
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x + 0.5 - q0[0], dy = y + 0.5 - q0[1];
          const s = (dx * by - dy * bx) / det, t = (ax * dy - ay * dx) / det;
          if (s < -EPS || s >= 1 + EPS || t < -EPS || t >= 1 + EPS) continue;
          const z = q0[2] + s * dza + t * dzb, di = y * W + x;
          if (z < depth[di] - 1e-3) continue;
          let tx = Math.floor((f[4] + Math.min(0.9999, Math.max(0, s)) * f[6]) * fx);
          let ty = Math.floor((f[5] + Math.min(0.9999, Math.max(0, t)) * f[7]) * fy);
          tx = Math.min(tex.width - 1, tx); ty = Math.min(tex.height - 1, ty);
          const ti = (ty * tex.width + tx) * 4, a = kind === "base" ? 255 : tex.data[ti + 3];
          if (a < 16) continue;
          const oi = di * 4, k = shade;
          if (a >= 250) {
            px[oi] = tex.data[ti] * k; px[oi + 1] = tex.data[ti + 1] * k; px[oi + 2] = tex.data[ti + 2] * k; px[oi + 3] = 255;
            depth[di] = z;
          } else {   // setengah transparan (mis. kaca/helm): campur dengan yang sudah ada
            const al = a / 255, bg = px[oi + 3] / 255;
            px[oi] = tex.data[ti] * k * al + px[oi] * (1 - al); px[oi + 1] = tex.data[ti + 1] * k * al + px[oi + 1] * (1 - al);
            px[oi + 2] = tex.data[ti + 2] * k * al + px[oi + 2] * (1 - al); px[oi + 3] = Math.min(255, (al + bg * (1 - al)) * 255);
          }
        }
      }
    }
  };

  for (const b of set.base) draw(b, skin, "base", null);
  if (cape && cape.width) {
    // Jubah: kotak 10x16x1 di punggung (z -3..-2), sisi bermotif menghadap keluar (-Z), miring 6 derajat dari tengkuk
    const c = Math.cos(CAPE_TILT), s = Math.sin(CAPE_TILT);
    const xf = {
      p: p => { const x = -p[0], z = -p[2], y = p[1] - 24, zr = z + 2; return [x, 24 + y * c - zr * s, -2 + y * s + zr * c]; },
      n: n => { const x = -n[0], z = -n[2]; return [x, n[1] * c - z * s, n[1] * s + z * c]; }
    };
    draw([-5, 5, 8, 24, 2, 3, 0, 0, 10, 16, 1], { data: cape.data, width: cape.width, height: cape.height, cape: true }, "base", xf);
  }
  const ON = ["hat", "jacket", "rightSleeve", "leftSleeve", "rightPants", "leftPants"];   // urutan sama dengan overlay
  set.overlay.forEach((b, i) => { if (!opt.parts || opt.parts[ON[i]] !== false) draw(inflated(b), skin, "overlay", null); });
}
