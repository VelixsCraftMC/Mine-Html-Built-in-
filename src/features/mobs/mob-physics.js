import { MobConfig as C } from "./mob-config.js";
import { WorldConfig as W } from "../blocks/config.js";

const STEP = 0.25;   // maks gerak per sub-langkah
const EPS = 1e-4;
const hit = [0, 0];

// Gerak + tabrakan satu tick untuk mob: gravitasi, redaman, dan penyelesaian tumbukan per sumbu terhadap bentuk blok asli (grid.overlapsBox).
// Jenis dengan slowFall (ayam) jatuh pelan: kecepatan vertikal x slowFall saat di udara dan turun.
// Dorongan serangan (kbx, kbz) ditambahkan ke gerak AI dan meluruh dengan gesekan yang sama (Java: knockback).
export function moveMob(m, grid) {
  const t = m.type, hw = m.width / 2, h = m.height;
  m.blocked = false;
  const wasGround = m.onGround;
  m.vy = (m.vy - C.gravity) * C.drag;
  if (t.slowFall && !wasGround && m.vy < 0) m.vy *= t.slowFall;
  const f = wasGround ? C.groundFriction : C.airFriction;
  const dx = m.vx + m.kbx, dy = m.vy, dz = m.vz + m.kbz;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / STEP));
  m.onGround = false;
  for (let i = 0; i < n; i++) {
    axis(m, grid, hw, h, 0, dx / n);
    axis(m, grid, hw, h, 2, dz / n);
    axis(m, grid, hw, h, 1, dy / n);
  }
  // Redam horizontal; item yang disetel langsung oleh AI (jalan) diatur di mob-ai tiap tick
  m.vx *= f; m.vz *= f;
  m.kbx *= f; m.kbz *= f;
  if (m.onGround && m.vy < 0) m.vy = 0;
  if (m.y < W.minY - 10) m.dead = true;   // jatuh ke void
}

function overlaps(m, grid, hw, h, x, y, z, out) {
  return grid.overlapsBox(x - hw, y, z - hw, x + hw, y + h, z + hw, out);
}

function axis(m, grid, hw, h, a, d) {
  if (d === 0) return;
  if (a === 0) {
    if (!overlaps(m, grid, hw, h, m.x + d, m.y, m.z, null)) { m.x += d; return; }
    m.vx = 0; m.kbx = 0; m.blocked = true;
  } else if (a === 2) {
    if (!overlaps(m, grid, hw, h, m.x, m.y, m.z + d, null)) { m.z += d; return; }
    m.vz = 0; m.kbz = 0; m.blocked = true;
  } else {
    if (!overlaps(m, grid, hw, h, m.x, m.y + d, m.z, hit)) { m.y += d; return; }
    if (d < 0) { m.y = hit[0] + EPS; m.onGround = true; }   // mendarat di permukaan atas bentuk yang ditumbuk
    else m.y = hit[1] - h - EPS;                            // kepala menumbuk langit-langit
    m.vy = 0;
  }
}

// Mob ada di dalam chunk yang sudah dimuat? Chunk yang belum ada = mob dibekukan (tidak disimulasikan, tidak jatuh ke void)
export function loaded(grid, m) {
  return grid.chunkAt(Math.floor(m.x) >> 4, Math.floor(m.z) >> 4) !== null;
}
