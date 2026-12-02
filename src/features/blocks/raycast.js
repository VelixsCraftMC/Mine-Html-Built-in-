const BOX = [0, 0, 0, 0, 0, 0];
const RAY = [0, 0, 0, 0, 0, 0, 0], PH = { nx: 0, ny: 0, nz: 0 };
// Probe untuk blok berkotak banyak (tangga): jarak sinar saat memasuki kotak b, atau -1 bila meleset (normal sementara di PH)
const probe = b => rayBox(b, RAY[0], RAY[1], RAY[2], RAY[3], RAY[4], RAY[5], RAY[6], PH);

// Sinar vs kotak b = [x0,y0,z0,x1,y1,z1]: jarak masuk (>= 0) dan normal sisi yang dikenai ditulis ke hit, atau -1 bila meleset
function rayBox(b, ox, oy, oz, dx, dy, dz, maxDist, hit) {
  const o = [ox, oy, oz], d = [dx, dy, dz];
  let t0 = 0, t1 = maxDist, axis = -1, sign = 0;
  for (let a = 0; a < 3; a++) {
    if (d[a] === 0) { if (o[a] < b[a] || o[a] > b[a + 3]) return -1; continue; }
    let ta = (b[a] - o[a]) / d[a], tb = (b[a + 3] - o[a]) / d[a], s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > t0) { t0 = ta; axis = a; sign = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  hit.nx = hit.ny = hit.nz = 0;
  if (axis === 0) hit.nx = sign; else if (axis === 1) hit.ny = sign; else if (axis === 2) hit.nz = sign;
  return t0;
}

// Sinar menembus grid blok (Amanatides-Woo). hit diisi ulang (tanpa alokasi per frame):
// { x, y, z, nx, ny, nz, dist } = blok yang kena + normal sisi yang dikenai. Mengembalikan hit atau null.
// partial(id, x, y, z, box) (opsional): true = blok lebih kecil dari satu sel (chest, pintu) dan box [x0,y0,z0,x1,y1,z1] diisi kotak mutlaknya;
// sinar hanya mengenai blok itu bila menembus kotaknya, jadi bagian sel yang kosong (pintu terbuka) bisa dibidik tembus.
export function raycast(grid, ox, oy, oz, dx, dy, dz, maxDist, hit, partial = null) {
  RAY[0] = ox; RAY[1] = oy; RAY[2] = oz; RAY[3] = dx; RAY[4] = dy; RAY[5] = dz; RAY[6] = maxDist;
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tx = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * tdx;
  let ty = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * tdy;
  let tz = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * tdz;
  let nx = 0, ny = 0, nz = 0, t = 0;
  while (t <= maxDist) {
    const id = grid.get(x, y, z);
    if (id !== 0 && partial && partial(id, x, y, z, BOX, probe)) {
      const th = rayBox(BOX, ox, oy, oz, dx, dy, dz, maxDist, hit);
      if (th >= 0) { hit.x = x; hit.y = y; hit.z = z; hit.dist = th; return hit; }
    } else if (id !== 0) {
      hit.x = x; hit.y = y; hit.z = z; hit.nx = nx; hit.ny = ny; hit.nz = nz; hit.dist = t;
      return hit;
    }
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}

// Arah pandang dari yaw/pitch kamera (sama dengan arah maju fisika: (sin yaw, -cos yaw))
export function lookDir(out, yaw, pitch) {
  const cp = Math.cos(pitch);
  out[0] = Math.sin(yaw) * cp;
  out[1] = -Math.sin(pitch);
  out[2] = -Math.cos(yaw) * cp;
  return out;
}
