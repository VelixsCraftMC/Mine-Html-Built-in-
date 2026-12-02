const TICK_MS = 50;       // 1 tick game
const BELOW = 0.2;        // blok di bawah kaki diambil dari y - 0,2 (getOnPos Java)
const SAFE_FALL = 3;      // jatuh <= 3 blok: tanpa pecahan pendaratan (sama dengan batas luka jatuh)
const TELEPORT = 10;      // loncatan lebih jauh dari ini dalam satu frame = teleport, bukan jatuh
const MIN_SPEED = 1;      // blok/detik: menempel di dinding sambil "lari" tidak mengeluarkan pecahan

// Pecahan blok di kaki pemain (Minecraft Java: Particles -> block): keluar saat LARI (1 per tick) dan saat MENDARAT dari jatuh
// > 3 blok (jumlah naik menurut jarak). Memakai tile blok yang diinjak (grass block = dirt tanpa warna). Berlaku di semua mode
// kecuali Spectator/mati; terbang tidak menghitung jatuh. Pelacak jatuh sendiri (tidak bergantung Vitals, jadi Creative ikut).
export class FootParticles {
  constructor(ctx, grid, particles) {
    this.ctx = ctx;
    this.grid = grid;
    this.particles = particles;
    this.acc = 0;
    this.fall = 0;
    this.last = [0, 0, 0];
    this.hasLast = false;
  }

  // Id blok yang diinjak di posisi kaki p (0 = udara)
  below(p) {
    return this.grid.get(Math.floor(p[0]), Math.floor(p[1] - BELOW), Math.floor(p[2]));
  }

  update(dtMs) {
    const p = this.ctx.player, pos = p.pos, l = this.last;
    if (p.spectator || p.dead) { this.fall = 0; this.acc = 0; this.hasLast = false; return; }
    if (this.hasLast) {
      if (Math.abs(pos[1] - l[1]) > TELEPORT || Math.hypot(pos[0] - l[0], pos[2] - l[2]) > TELEPORT) this.fall = 0;
      else if (p.flying) this.fall = 0;
      else {
        if (pos[1] < l[1]) this.fall += l[1] - pos[1];
        if (p.bedLandFx) { p.bedLandFx = 0; this.fall = 0; }   // mendarat di bed: tanpa pecahan, jarak jatuh diulang (Java: fallDistance = 0)
        else if (p.onGround) this.land(p);
      }
    }
    l[0] = pos[0]; l[1] = pos[1]; l[2] = pos[2];
    this.hasLast = true;
    this.sprint(p, dtMs);
  }

  land(p) {
    const f = this.fall;
    this.fall = 0;
    if (f <= SAFE_FALL) return;
    const id = this.below(p.pos);
    if (id !== 0) this.particles.land(p.pos[0], p.pos[1], p.pos[2], id, f);
  }

  sprint(p, dtMs) {
    const v = p.vel;
    if (!p.sprinting || p.flying || Math.hypot(v[0], v[2]) < MIN_SPEED) { this.acc = 0; return; }
    this.acc += dtMs;
    for (let n = 0; this.acc >= TICK_MS && n < 5; n++) {
      this.acc -= TICK_MS;
      const id = this.below(p.pos);
      if (id !== 0) this.particles.sprint(p.pos[0], p.pos[1], p.pos[2], v[0], v[2], id);
    }
    if (this.acc >= TICK_MS) this.acc = 0;
  }

  dispose() {
    this.ctx = this.grid = this.particles = null;
  }
}
