import { ItemAnim } from "./item-anim.js";

const TAU = Math.PI * 2;
const SPIN_MS = 1600;     // di tepat titik spawn arahnya tidak ada: jarum berputar (seperti Minecraft)
const NEAR2 = 0.25;       // kuadrat jarak (blok) dianggap "di titik spawn"

// Compass: jarum menunjuk titik spawn pemain. Yaw 0 = utara (-z), bertambah searah jarum jam (lihat lookDir di blocks/raycast.js),
// jadi arah ke spawn = atan2(dx, -dz) dan sudut di layar = arah itu dikurangi yaw. Jarum lurus ke atas = spawn tepat di depan.
ItemAnim.register("compass", (a, s) => {
  const n = a.frames, p = s.player.pos, dx = s.spawn.x - p[0], dz = s.spawn.z - p[2];
  const t = dx * dx + dz * dz < NEAR2 ? performance.now() / SPIN_MS : (Math.atan2(dx, -dz) - s.camera.yaw) / TAU;
  return (((Math.round(t * n) + (a.offset | 0)) % n) + n) % n;
});
