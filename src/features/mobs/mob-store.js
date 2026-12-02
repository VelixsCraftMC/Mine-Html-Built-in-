import { Mob } from "./mob.js";
import { MobTypes } from "./mob-types.js";
import { MobConfig as C } from "./mob-config.js";
import { moveMob, loaded } from "./mob-physics.js";
import { tickAI, tickLimbs } from "./mob-ai.js";
import { MoveConfig } from "../movement/config.js";
import { GameClock } from "../../core/clock/game-clock.js";

const PLAYER = { x: 0, y: 0, z: 0, valid: false };

// Semua mob di dunia: spawn, tick tetap 50 ms (AI -> fisika -> ayun kaki -> pertumbuhan), despawn, pukulan, mati, bidikan, dan spawn egg.
// Mob di chunk yang belum dimuat dibekukan (tidak jalan, tidak jatuh ke void) dan lanjut saat chunk kembali.
// fx (dipasang MobLayer): { hit(mob, x, y, z, crit), poof(x, y, z) } untuk partikel pukulan dan asap saat mati.
export class MobStore {
  constructor(ctx, grid) {
    this.ctx = ctx;
    this.grid = grid;
    this.mobs = [];
    this.acc = 0;
    this.alpha = 0;            // bagian tick yang sudah berjalan (0..1), untuk interpolasi render
    this.last = GameClock.now;
    this.eye = [0, 0, 0];      // posisi mata pemain (untuk culling jarak)
    this.tmp = { dist: 0, mob: null, x: 0, y: 0, z: 0 };
    this.fx = null;
  }

  // Memunculkan mob jenis typeId di (x, y, z). opt.baby, opt.yaw. Melebihi maxMobs: yang tertua dihapus.
  spawn(typeId, x, y, z, opt = {}) {
    const type = MobTypes.get(typeId);
    if (!type) return null;
    if (this.mobs.length >= C.maxMobs) this.mobs.shift();
    const m = new Mob(type, x, y, z, !!opt.baby);
    if (opt.yaw !== undefined) m.yaw = m.pyaw = opt.yaw;
    this.mobs.push(m);
    return m;
  }

  update() {
    const now = GameClock.now, dt = Math.min(now - this.last, C.maxFrameMs);
    this.last = now;
    const p = this.ctx.player;
    this.eye[0] = p.pos[0]; this.eye[1] = p.pos[1] + p.eye; this.eye[2] = p.pos[2];
    PLAYER.x = this.eye[0]; PLAYER.y = this.eye[1]; PLAYER.z = this.eye[2];
    PLAYER.valid = !p.dead && !p.spectator;
    this.acc += dt;
    while (this.acc >= C.tickMs) { this.acc -= C.tickMs; this.tick(); }
    this.alpha = this.acc / C.tickMs;
  }

  tick() {
    const mobs = this.mobs, g = this.grid;
    for (let i = mobs.length - 1; i >= 0; i--) {
      const m = mobs[i];
      m.px = m.x; m.py = m.y; m.pz = m.z; m.pyaw = m.yaw;
      m.pheadYaw = m.headYaw; m.pheadPitch = m.headPitch; m.plimbPos = m.limbPos; m.plimbSpeed = m.limbSpeed;
      if (!loaded(g, m)) continue;   // chunk belum dimuat: bekukan
      if (m.dying) this.tickDying(m);
      else {
        if (this.shouldDespawn(m)) m.dead = true;
        if (!m.dead) {
          tickAI(m, g, PLAYER);
          moveMob(m, g);
          tickLimbs(m);
          if (m.type.tick) m.type.tick(m);
          m.age++;
          if (m.baby && --m.growLeft <= 0) m.baby = false;   // dewasa: kotak tabrak ikut membesar
        }
      }
      if (m.hurtTime > 0) m.hurtTime--;
      if (m.dead) mobs.splice(i, 1);
    }
  }

  // Mati (LivingEntity.tickDeath): roboh dan terpental sebentar, lalu asap (poof) dan hilang setelah deathTicks tick
  tickDying(m) {
    moveMob(m, this.grid);
    tickLimbs(m);
    if (m.type.tick) m.type.tick(m);
    if (++m.deathTime < C.deathTicks) return;
    if (this.fx) this.fx.poof(m.x, m.y + 0.1, m.z);
    m.dead = true;
  }

  // Aturan despawn Minecraft Wiki: lebih dari instantDist dari pemain = hilang; antara randomDist dan instantDist = peluang 1/800 per tick
  // setelah hidup 30 detik; dalam randomDist tidak pernah. Hanya untuk jenis despawn = true dan mob yang tidak persistent.
  shouldDespawn(m) {
    if (!m.type.despawn || m.persistent) return false;
    const d = Math.hypot(m.x - this.eye[0], m.y - this.eye[1], m.z - this.eye[2]), R = C.despawn;
    if (d > R.instantDist) return true;
    return d > R.randomDist && m.age > R.minAgeTicks && Math.random() < R.chance;
  }

  // Pukulan dari pemain. pick = hasil pick() (mob yang kena dan titik kenanya). Mengembalikan true bila pukulan terjadi.
  // Cooldown 250 ms (sama dengan Attack Indicator). Critical = pemain sedang jatuh (di udara, turun, tidak lari) -> kerusakan x1,5.
  attack(pick) {
    const p = this.ctx.player, m = pick && pick.mob, now = GameClock.now;
    if (!m || m.dying || m.dead || p.dead || p.spectator) return false;
    if (now - p.attackAt < MoveConfig.attackCooldownMs) return false;
    p.attackAt = now;
    p.aimEntity = true;
    const crit = !p.onGround && !p.flying && !p.sprinting && p.vel[1] < 0;
    this.hurt(m, C.attackDamage * (crit ? C.critMul : 1), p.pos[0], p.pos[2]);
    if (this.fx) this.fx.hit(m, pick.x, pick.y, pick.z, crit);
    return true;
  }

  // Kerusakan: darah berkurang, kedip merah, lari panik, dorongan menjauhi (sx, sz) bila diberikan (penyerang).
  // Darah habis = roboh. Tanpa sx (mis. /kill) = tanpa dorongan.
  hurt(m, amount, sx, sz) {
    if (m.dying || m.dead || !(amount > 0)) return;
    m.health = Math.max(0, m.health - amount);
    m.hurtTime = C.hurtTicks;
    m.panicLeft = C.panicTicks;
    if (sx !== undefined) {
      const dx = m.x - sx, dz = m.z - sz, d = Math.hypot(dx, dz) || 1;
      m.kbx = dx / d * C.knockback; m.kbz = dz / d * C.knockback;
      if (m.onGround) m.vy = Math.min(0.4, m.vy / 2 + 0.4);   // Java: terpental sedikit ke atas
    }
    if (m.health <= 0) { m.dying = true; m.deathTime = 0; m.vx = m.vz = 0; m.panicLeft = 0; m.ai.move = "idle"; }
  }

  // /kill: mob roboh seketika (tanpa dorongan), lalu asap seperti mati biasa
  kill(m) {
    this.hurt(m, Infinity);
  }

  // /tp: mob langsung dipindah ke (x, y, z) tanpa interpolasi dan tanpa sisa gerak
  teleport(m, x, y, z) {
    m.x = m.px = x; m.y = m.py = y; m.z = m.pz = z;
    m.vx = m.vy = m.vz = 0; m.kbx = m.kbz = 0;
    m.onGround = false;
    m.ai.move = "idle"; m.ai.wait = 0;
  }

  // Mob yang kena sinar (ox,oy,oz) arah d (satuan) dalam maxDist; hasil { mob, dist, x, y, z } (objek dipakai ulang) atau null.
  // Mob yang sedang roboh tidak bisa dipukul.
  pick(ox, oy, oz, d, maxDist) {
    let best = null, bestT = maxDist;
    for (const m of this.mobs) {
      if (m.dying) continue;
      const hw = m.width / 2, t = rayAabb(ox, oy, oz, d, m.x - hw, m.y, m.z - hw, m.x + hw, m.y + m.height, m.z + hw, bestT);
      if (t >= 0 && t < bestT) { bestT = t; best = m; }
    }
    if (!best) return null;
    const r = this.tmp;
    r.mob = best; r.dist = bestT;
    r.x = ox + d[0] * bestT; r.y = oy + d[1] * bestT; r.z = oz + d[2] * bestT;
    return r;
  }

  // Spawn egg dipakai. target = mob yang dibidik (atau null); at = [x, y, z] titik di blok yang dibidik (atau null).
  // Pada ayam dewasa sejenis: anak ayam muncul di dekatnya. Selain itu: dewasa muncul di titik blok. true = dipakai (egg berkurang).
  useEgg(typeId, target, at) {
    const type = MobTypes.get(typeId);
    if (!type) return false;
    if (target && target.type === type && !target.baby) {
      const a = Math.random() * Math.PI * 2;
      this.spawn(typeId, target.x + Math.sin(a) * 0.3, target.y, target.z - Math.cos(a) * 0.3, { baby: true });
      return true;
    }
    if (!at) return false;
    this.spawn(typeId, at[0], at[1], at[2], { yaw: Math.random() * Math.PI * 2 });
    return true;
  }

  // Bayangan bulat di bawah tiap mob yang terlihat
  shadows(sh) {
    for (const m of this.mobs) {
      const a = this.alpha, r = m.type.shadow * (m.baby ? 0.5 : 1);
      sh.add(m.px + (m.x - m.px) * a, m.py + (m.y - m.py) * a, m.pz + (m.z - m.pz) * a, r, 1);
    }
  }

  dispose() {
    this.mobs.length = 0;
    this.fx = null;
    this.ctx = this.grid = null;
  }
}

// Sinar vs kotak: jarak masuk (>= 0) atau -1 bila meleset / lebih jauh dari maxT
function rayAabb(ox, oy, oz, d, x0, y0, z0, x1, y1, z1, maxT) {
  let t0 = 0, t1 = maxT;
  const o = [ox, oy, oz], lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (let a = 0; a < 3; a++) {
    if (d[a] === 0) { if (o[a] < lo[a] || o[a] > hi[a]) return -1; continue; }
    let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  return t0;
}
