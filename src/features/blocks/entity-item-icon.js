const DEG = Math.PI / 180;

// Resolusi kanvas ikon (hotbar, inventory, tab). Ikon digambar jauh lebih besar dari 16 px lalu ditampilkan dengan ukuran GUI 16 px
// TANPA image-rendering: pixelated, jadi tepi dan isi ikon halus (tidak berundak/kotak-kotak) pada skala GUI berapa pun.
export const ICON_RES = 128;
const SUPERSAMPLE = 2;            // dirender 2x lalu diperkecil: tepi kubus anti-alias
const MAX_CANVAS = 4096;         // batas teknis lebar kanvas ikon (px, sebelum diperkecil): sekitar 16 slot
const SMOOTH_TEXTURE = true;      // true = tekstur disampling bilinear (halus); false = texel tajam per kotak
const samples = new WeakMap();   // gambar -> { w, h, d } piksel RGBA (dibaca sekali)

function pixels(img) {
  let s = samples.get(img);
  if (!s) {
    const w = img.width, h = img.height, c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    s = { w, h, d: g.getImageData(0, 0, w, h).data };
    samples.set(img, s);
  }
  return s;
}

// Ikon isometrik halus: dirender di size x size (2x out) dengan sampling tekstur bilinear, lalu diperkecil ke out x out (anti-alias).
// faces = { n, verts (px model), uv (0..1, 4 titik; 0 = (u0,v0), 1 = (u0,v1), 3 = (u1,v0)), image? (default = image) }; yaw dalam rad.
export const DEFAULT_GUI = { rotation: [30, 225, 0], translation: [0, 0, 0], scale: 0.625 };   // display.gui bawaan model blok Java

// Ikon memakai display.gui seperti Minecraft Java: ukuran TETAP (1 px model = scale * out/16 px layar), bukan dipaskan ke kanvas,
// jadi blok lebih kecil dari slot dan chest sedikit lebih kecil dari kubus. gui = { rotation: [x, y, z], translation: [x, y, z], scale }.
// Sumbu Y: yaw = rotation[1] - 90 untuk sisi dalam koordinat model Java; kubus blok (sisi dalam koordinat kita) memakai yaw tambahan 180 dari pemanggil.
export function drawModelIcon(faces, image, yaw, gui = DEFAULT_GUI, out = ICON_RES, size = out * SUPERSAMPLE) {
  const TILT = gui.rotation[0] * DEG, k = size / 16;
  let sc = Array.isArray(gui.scale) ? gui.scale[0] : gui.scale;
  const flat = !!gui.flat, sharp = !!gui.sharp;   // flat: tanpa bayangan sisi (sprite 2D); sharp: texel tajam, tanpa penghalusan
  const ca = Math.cos(yaw), sa = Math.sin(yaw), ct = Math.cos(TILT), st = Math.sin(TILT);
  // Titik model (px, pusat 8,8,8) -> [layar x, layar y (ke bawah), kedalaman (besar = dekat)]
  const proj = (x, y, z) => {
    const a = x - 8, b = y - 8, d = z - 8, z1 = -a * sa + d * ca;
    return [a * ca + d * sa, -(b * ct - z1 * st), b * st + z1 * ct];
  };
  const vis = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of faces) {
    const n = proj(f.n[0] + 8, f.n[1] + 8, f.n[2] + 8);
    if (n[2] < 0.01) continue;                       // membelakangi kamera
    const p = f.verts.map(v => proj(v[0], v[1], v[2]));
    for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    vis.push({ f, p, mul: flat || f.n[1] > 0.5 ? 1 : n[0] < 0 ? 0.8 : 0.6, depth: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4 });
  }
  // Model yang melewati slot (mis. senjata panjang dari Blockbench): kanvas diperlebar simetris (pad = lebar tambahan tiap sisi,
  // kelipatan 1/4 slot) supaya ikon keluar dari slot ke segala sisi tanpa dipotong. TIDAK ada batas ukuran model; hanya batas teknis
  // kanvas (MAX_CANVAS px). fit_to_frame: true pada slot gui = ikon dijepit masuk bingkai slot (tidak keluar).
  const tr0 = gui.translation || [0, 0, 0];
  if (gui.fit_to_frame && vis.length) {
    const e = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)), t = Math.min(7, Math.max(Math.abs(tr0[0]), Math.abs(tr0[1])));
    if (e * sc + t > 8) sc = (8 - t) / e;
  }
  let pad = 0;
  if (vis.length) {
    const need = Math.max(Math.abs(x0 * sc + tr0[0]), Math.abs(x1 * sc + tr0[0]), Math.abs(y0 * sc - tr0[1]), Math.abs(y1 * sc - tr0[1]));
    pad = need > 8.5 ? Math.ceil((need - 8) / 16 * 4) / 4 : 0;
    pad = Math.min(pad, (MAX_CANVAS / size - 1) / 2);
  }
  const mul = 1 + 2 * pad, SZ = Math.round(size * mul), OUT = Math.round(out * mul);
  const px = new Uint8ClampedArray(SZ * SZ * 4);
  if (vis.length) {
    vis.sort((a, b) => a.depth - b.depth);   // terjauh dulu, yang dekat menimpa
    const s = k * sc, tr = gui.translation || [0, 0, 0];
    const ox = SZ / 2 + tr[0] * k, oy = SZ / 2 - tr[1] * k;   // pusat model (8,8,8) di tengah kanvas, lalu geser translation (y positif = naik)
    for (const { f, p, mul } of vis) {
      const q = p.map(v => [v[0] * s + ox, v[1] * s + oy]);
      const T = pixels(f.image || image);
      const u0 = f.uv[0][0] * T.w, v0 = f.uv[0][1] * T.h, du = f.uv[3][0] * T.w - u0, dv = f.uv[1][1] * T.h - v0;
      // Piksel layar -> (a, b) di sisi: q0 + a (q3 - q0) + b (q1 - q0)
      const ax = q[3][0] - q[0][0], ay = q[3][1] - q[0][1], bx = q[1][0] - q[0][0], by = q[1][1] - q[0][1];
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-6) continue;
      const nu = du < 0 ? -1e-6 : 1e-6, nv = dv < 0 ? -1e-6 : 1e-6;
      const minX = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0], q[3][0]))), maxX = Math.min(SZ - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0], q[3][0])));
      const minY = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1], q[3][1]))), maxY = Math.min(SZ - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1], q[3][1])));
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x + 0.5 - q[0][0], dy = y + 0.5 - q[0][1];
          const a = (dx * by - dy * bx) / det, b = (ax * dy - ay * dx) / det;
          if (a < 0 || a >= 1 || b < 0 || b >= 1) continue;
          const o = (y * SZ + x) * 4, uu = u0 + a * du + nu, vv = v0 + b * dv + nv;
          if (SMOOTH_TEXTURE && !sharp) {
            // bilinear dengan alfa premultiplied; texel di luar tepi dijepit
            const fx = uu - 0.5, fy = vv - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), wx = fx - ix, wy = fy - iy;
            let r = 0, gg = 0, bb = 0, aa = 0;
            for (let k = 0; k < 4; k++) {
              const cx = Math.min(T.w - 1, Math.max(0, ix + (k & 1))), cy = Math.min(T.h - 1, Math.max(0, iy + (k >> 1)));
              const w = ((k & 1) ? wx : 1 - wx) * ((k >> 1) ? wy : 1 - wy), ti = (cy * T.w + cx) * 4, al = T.d[ti + 3] / 255 * w;
              r += T.d[ti] * al; gg += T.d[ti + 1] * al; bb += T.d[ti + 2] * al; aa += al;
            }
            if (aa < 0.5) continue;               // transparan: tampilkan sisi di belakangnya
            px[o] = r / aa * mul; px[o + 1] = gg / aa * mul; px[o + 2] = bb / aa * mul; px[o + 3] = 255;
          } else {
            const tx = Math.min(T.w - 1, Math.max(0, Math.floor(uu))), ty = Math.min(T.h - 1, Math.max(0, Math.floor(vv)));
            const ti = (ty * T.w + tx) * 4;
            if (T.d[ti + 3] < 128) continue;
            px[o] = T.d[ti] * mul; px[o + 1] = T.d[ti + 1] * mul; px[o + 2] = T.d[ti + 2] * mul; px[o + 3] = 255;
          }
        }
      }
    }
  }
  const small = document.createElement("canvas");
  small.width = small.height = SZ;
  small.getContext("2d").putImageData(new ImageData(px, SZ, SZ), 0, 0);
  const c = document.createElement("canvas");
  c.width = c.height = OUT;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(small, 0, 0, OUT, OUT);
  return c;   // lebar OUT = out * (1 + 2 * pad): lihat paintIcon (icon-fit.js) untuk menampilkannya di slot
}
