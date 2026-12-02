// Item yang kubusnya menumpuk blok padat (blok dipasang di atasnya, dilempar ke dinding, isi chest keluar sebelum chest hilang)
// didorong keluar ke sisi bebas TERDEKAT, seperti Minecraft Java (Entity.moveTowardsClosestSpace): barat, timur, utara, selatan,
// atau atas (tidak pernah ke bawah). Selama masih terkubur, item tidak jatuh dan tidak bertabrakan.
const PUSH = 2;        // kecepatan dorong (blok/detik) = 0,1 blok per tick Java
const SEARCH = 0.05;   // langkah pencarian sisi bebas (blok)
const SIDE_MAX = 1.6;  // jarak mendatar maksimum yang dicari
const UP_MAX = 40;     // jarak ke atas maksimum yang dicari (item terkubur dalam tanah tetap bisa keluar lewat atas)
const DIRS = [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0]];

// Jarak terpendek ke posisi bebas pada arah dir; Infinity bila tidak ada dalam batas
function freeDistance(drops, it, dir, max) {
  for (let d = SEARCH; d <= max; d += SEARCH) {
    if (!drops.overlaps(it.x + dir[0] * d, it.y + dir[1] * d, it.z + dir[2] * d)) return d;
  }
  return Infinity;
}

// Dorong item yang terkubur satu langkah (dt detik). Mengembalikan true bila item memang terkubur frame ini.
export function pushOutOfBlocks(drops, it, dt) {
  if (!drops.overlaps(it.x, it.y, it.z)) return false;
  let best = null, bestD = Infinity;
  for (let i = 0; i < DIRS.length; i++) {
    const dir = DIRS[i], d = freeDistance(drops, it, dir, dir[1] ? UP_MAX : SIDE_MAX);
    if (d < bestD) { bestD = d; best = dir; }   // seri: arah yang lebih dulu di DIRS menang
  }
  if (!best) best = DIRS[4];   // tidak ada ruang di sekitar: tetap naik
  const s = Math.min(bestD === Infinity ? PUSH * dt : bestD, PUSH * dt);
  it.x += best[0] * s; it.y += best[1] * s; it.z += best[2] * s;
  it.vx = it.vy = it.vz = 0;
  it.ground = false;
  it.rest = false;
  return true;
}
