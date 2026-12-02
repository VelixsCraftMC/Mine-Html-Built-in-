import { raycast } from "./raycast.js";

const CORNER = 0.1;   // lebar "kotak kamera" (sama seperti Minecraft: 8 sudut +-0,1)
const MIN_DIST = 0;   // kamera boleh menempel di mata pemain
const hit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dist: 0 };

// Memendekkan jarak kamera orang ketiga agar tidak menembus blok.
// Dari mata pemain ditembakkan 8 sinar (digeser +-CORNER) searah kamera; jarak terpendek yang menumbuk
// blok dipakai, jadi sudut layar juga tidak masuk ke dalam blok. Tanpa alokasi per frame.
export function clipCameraDistance(grid, ex, ey, ez, dx, dy, dz, dist, partial = null) {
  let best = dist;
  for (let i = 0; i < 8; i++) {
    const ox = ex + ((i & 1) ? CORNER : -CORNER);
    const oy = ey + ((i & 2) ? CORNER : -CORNER);
    const oz = ez + ((i & 4) ? CORNER : -CORNER);
    const h = raycast(grid, ox, oy, oz, dx, dy, dz, best, hit, partial);
    if (h && h.dist < best) best = h.dist;
  }
  return best > MIN_DIST ? best : MIN_DIST;
}
