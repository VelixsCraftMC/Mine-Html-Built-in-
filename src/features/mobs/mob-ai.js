import { MobConfig as C } from "./mob-config.js";
import { angleDiff } from "./mob.js";

const DEG = Math.PI / 180;
const BODY_TURN = 90 * DEG;     // putaran badan maks per tick saat berjalan (MoveControl Java)
const HEAD_TURN = 10 * DEG;     // putaran kepala maks per tick (LookControl)
const HEAD_PITCH_TURN = 40 * DEG;
const HEAD_LIMIT = 75 * DEG;    // kepala boleh menoleh sejauh ini dari badan; lebih dari itu badan ikut berputar
const ARRIVE = 0.35;            // jarak (blok) dianggap sampai di tujuan
const STUCK_TICKS = 30;         // tidak maju selama ini = menyerah, lalu berhenti sebentar

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toward = (cur, target, max) => cur + clamp(target - cur, -max, max);
const between = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

// Kolom (x, z): y kaki yang aman (blok padat di bawah, dua sel kosong di atas) dekat fromY, atau null
function groundAt(grid, x, z, fromY) {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let y = Math.floor(fromY) + 3; y >= Math.floor(fromY) - 4; y--) {
    if (grid.isSolid(bx, y - 1, bz) && !grid.isSolid(bx, y, bz) && !grid.isSolid(bx, y + 1, bz)) return y;
  }
  return null;
}

// AI satu tick. Perilaku (Minecraft: WaterAvoidingRandomStrollGoal, PanicGoal, LookAtPlayerGoal, RandomLookAroundGoal):
//   gerak: "panic" (terluka: lari ke titik acak <= panicRange blok, speed x panicSpeed) > "idle" (berdiri, peluang 1/strollInterval
//          tiap tick mulai jalan) -> "walk" (menuju titik acak <= strollRange blok) -> "stay" (berhenti sebentar) -> "idle"
//   lihat: "player" (kepala mengikuti pemain dalam lookRange, 40-80 tick) > "around" (menoleh ke arah acak, 20-40 tick) > "none"
// player = { x, y(eye), z, valid } ; grid = BlockGrid
// Ayun kaki TIDAK di sini: tickLimbs() dipanggil setelah fisika, karena butuh jarak yang benar-benar ditempuh.
export function tickAI(m, grid, player) {
  if (m.panicLeft > 0) m.panicLeft--;
  const ai = m.ai, t = m.type;
  tickMove(m, ai, t, grid);
  tickLook(m, ai, t, player);
  turnBody(m, ai);
}

// Ayun kaki (WalkAnimationState Java): dihitung dari jarak yang ditempuh tick ini, sesudah fisika (m.px/pz = posisi sebelum tick).
export function tickLimbs(m) {
  const moved = Math.hypot(m.x - m.px, m.z - m.pz);
  m.limbSpeed += (Math.min(moved * 4, 1) - m.limbSpeed) * 0.4;
  m.limbPos += m.limbSpeed;
}

function tickMove(m, ai, t, grid) {
  if (m.panicLeft > 0) { tickPanic(m, ai, t, grid); return; }
  if (ai.move === "panic") { ai.move = "idle"; ai.wait = 0; }   // panik selesai: kembali ke kebiasaan biasa
  if (ai.move === "idle") {
    if (ai.wait > 0) ai.wait--;
    else if (Math.random() < 1 / t.strollInterval) startWalk(m, ai, t, grid);
    return;
  }
  if (ai.move === "stay") {
    if (--ai.timer <= 0) ai.move = "idle";
    return;
  }
  // walk
  const d = Math.hypot(ai.tx - m.x, ai.tz - m.z);
  if (d < ARRIVE || ++ai.timer > 400) { stop(ai, t); return; }
  pursue(m, ai, m.baby ? t.baby.speed : t.speed);
  if (ai.stuck > STUCK_TICKS) stop(ai, t);   // terhalang / terjepit: menyerah
}

// Panik: bila tujuan sudah dicapai, macet, atau habis waktunya, pilih titik lari baru (PanicGoal Java: findRandomPos)
function tickPanic(m, ai, t, grid) {
  const d = Math.hypot(ai.tx - m.x, ai.tz - m.z);
  const fresh = ai.move !== "panic";
  if (fresh || d < ARRIVE || ai.stuck > STUCK_TICKS || ++ai.timer > C.panicLegTicks) {
    if (!startSpot(m, ai, grid, 2, C.panicRange, "panic")) return;   // tidak ada tempat lari: diam sebentar
  }
  pursue(m, ai, t.speed * (t.panicSpeed || 1));
}

// Menuju (ai.tx, ai.tz) dengan kecepatan speed (blok/tick): badan ikut berputar, lompat bila terhalang satu blok,
// dan ai.stuck naik selama tidak maju (dibaca pemanggil).
function pursue(m, ai, speed) {
  const dx = ai.tx - m.x, dz = ai.tz - m.z, d = Math.hypot(dx, dz) || 1;
  const sp = speed * (m.onGround ? 1 : 0.4);
  m.vx = dx / d * sp; m.vz = dz / d * sp;
  const want = Math.atan2(dx, -dz);
  m.yaw += clamp(angleDiff(want, m.yaw), -BODY_TURN, BODY_TURN);
  if (m.blocked && m.onGround) m.vy = C.jumpSpeed;   // tertahan satu blok: lompat (JumpControl)
  if (Math.hypot(m.x - ai.lx, m.z - ai.lz) < 0.02) ai.stuck++;
  else ai.stuck = 0;
  ai.lx = m.x; ai.lz = m.z;
}

// Titik acak berjarak [minR, maxR] blok yang permukaannya tidak terlalu beda tinggi. Mengisi ai.tx/tz dan mengganti gerak.
function startSpot(m, ai, grid, minR, maxR, move) {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, r = minR + Math.random() * (maxR - minR);
    const x = m.x + Math.sin(a) * r, z = m.z - Math.cos(a) * r, y = groundAt(grid, x, z, m.y);
    if (y === null || Math.abs(y - m.y) > 3) continue;
    ai.move = move; ai.tx = x; ai.tz = z; ai.timer = 0; ai.stuck = 0; ai.lx = m.x; ai.lz = m.z;
    return true;
  }
  return false;
}

function startWalk(m, ai, t, grid) {
  startSpot(m, ai, grid, 2, t.strollRange, "walk");
}

// Sampai / menyerah: berdiri diam sebentar (stay) sebelum boleh berjalan lagi
function stop(ai, t) {
  ai.move = "stay";
  ai.timer = between(t.stayMin, t.stayMax);
}

function tickLook(m, ai, t, player) {
  const eyeX = m.x, eyeY = m.eyeY, eyeZ = m.z;
  let near = false, dist = 0;
  if (player && player.valid) {
    dist = Math.hypot(player.x - eyeX, player.y - eyeY, player.z - eyeZ);
    near = dist <= t.lookRange;
  }
  if (ai.look === "player") {
    if (!near || --ai.lookTicks <= 0) ai.look = "none";
  } else if (ai.look === "around") {
    if (--ai.lookTicks <= 0) ai.look = "none";
  }
  if (ai.look === "none") {
    if (near && Math.random() < 0.02) { ai.look = "player"; ai.lookTicks = between(40, 80); }
    else if (Math.random() < 0.02) {
      ai.look = "around"; ai.lookTicks = between(20, 40);
      ai.lookYaw = Math.random() * Math.PI * 2;
      ai.lookPitch = (Math.random() * 2 - 1) * 0.35;
    }
  }
  let wantYaw = m.yaw, wantPitch = 0;
  if (ai.look === "player") {
    const dx = player.x - eyeX, dy = player.y - eyeY, dz = player.z - eyeZ;
    wantYaw = Math.atan2(dx, -dz);
    wantPitch = -Math.atan2(dy, Math.hypot(dx, dz));
  } else if (ai.look === "around") {
    wantYaw = ai.lookYaw; wantPitch = ai.lookPitch;
  }
  // kepala menoleh maks HEAD_LIMIT dari badan; kelebihannya diserahkan ke badan (turnBody)
  const rel = angleDiff(wantYaw, m.yaw);
  ai.overshoot = Math.abs(rel) > HEAD_LIMIT ? rel - clamp(rel, -HEAD_LIMIT, HEAD_LIMIT) : 0;
  m.headYaw = toward(m.headYaw, clamp(rel, -HEAD_LIMIT, HEAD_LIMIT), HEAD_TURN);
  m.headPitch = toward(m.headPitch, clamp(wantPitch, -0.7, 0.7), HEAD_PITCH_TURN);
}

// Badan berdiri diam tapi pandangan melewati batas leher: badan memutar sisanya (BodyRotationControl)
function turnBody(m, ai) {
  if (ai.move === "walk" || ai.move === "panic" || !ai.overshoot) return;
  m.yaw += clamp(ai.overshoot, -HEAD_TURN, HEAD_TURN);
  m.headYaw = clamp(m.headYaw - clamp(ai.overshoot, -HEAD_TURN, HEAD_TURN), -HEAD_LIMIT, HEAD_LIMIT);
}
