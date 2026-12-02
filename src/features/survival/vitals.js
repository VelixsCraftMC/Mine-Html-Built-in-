import { SurvivalConfig as S } from "./config.js";
import { Experience } from "./experience.js";

const TELEPORT = 10;   // loncatan posisi lebih jauh dari ini dalam satu frame = teleport (bukan jatuh / lari)

// Status Survival pemain (ctx.vitals): darah, lapar, saturation, exhaustion, dan XP. Hanya data + aturan Minecraft Java;
// tampilan ada di screens/hud/widgets/vitals-bars.js. Aturan berjalan hanya saat player.survival (Creative/Spectator kebal).
//   Exhaustion > 4  -> saturation -1 (habis = lapar -1).
//   Lapar 20 + saturation > 0 + terluka -> sembuh tiap 10 tick; lapar >= 18 + terluka -> sembuh 1 HP tiap 80 tick.
//   Setiap kesembuhan menambah exhaustion, jadi regenerasi menguras bar lapar. Lapar 0 -> luka 1 HP tiap 80 tick.
export class Vitals {
  constructor(ctx) {
    this.ctx = ctx;
    this.xp = new Experience(() => { this.version++; });
    this.version = 0;          // naik tiap darah/lapar/XP berubah (tampilan menggambar ulang)
    this.ticks = 0;            // tick game Survival (dasar kedip dan getar ikon)
    this.acc = 0;
    this.last = [0, 0, 0];
    this.reset();
  }

  // Pemain baru / respawn: darah dan lapar penuh, XP hilang
  reset() {
    this.health = S.maxHealth;
    this.food = S.maxFood;
    this.saturation = S.startSaturation;
    this.exhaustion = 0;
    this.timer = 0;
    this.fall = 0;
    this.hasLast = false;
    this.blinkUntil = 0;
    this.displayHealth = this.health;
    this.displayUntil = 0;
    this.xp.level = 0;
    this.xp.progress = 0;
    if (this.ctx.player) this.ctx.player.hurtTime = 0;
    this.version++;
  }

  get active() {
    const p = this.ctx.player;
    return p.survival && !p.dead;
  }

  // Darah yang digambar: hati terisi = ceil(HP), seperti Minecraft
  get shownHealth() { return Math.ceil(this.health - 1e-6); }

  // Setelah darah berubah, hati lama masih ditampilkan sebentar sambil berkedip
  get shownBefore() { return this.ticks < this.displayUntil ? this.displayHealth : this.shownHealth; }

  get blinking() {
    const left = this.blinkUntil - this.ticks;
    return left > 0 && Math.floor(left / 3) % 2 === 1;
  }

  update(dtMs) {
    const p = this.ctx.player;
    if (p.hurtTime > 0) p.hurtTime = Math.max(0, p.hurtTime - dtMs / S.tickMs);   // efek terluka berjalan terus, juga saat mati
    p.canSprint = !(p.survival && this.food <= S.sprintMinFood);   // lapar <= 6: tidak bisa lari
    p.noInventory = p.survival && !S.inventoryEnabled;             // Survival Inventory: sementara dinonaktifkan
    if (!this.active) {
      p.jumped = false; p.headBumped = false; p.bedLand = 0;
      this.fall = 0; this.acc = 0; this.hasLast = false;
      return;
    }
    this.track(p);
    this.acc += dtMs;
    for (let n = 0; this.acc >= S.tickMs && n < 5; n++) { this.acc -= S.tickMs; this.tick(); }
    if (this.acc >= S.tickMs) this.acc = 0;   // tertinggal jauh: buang sisa
  }

  // Dibaca tiap frame: lompat, lari, dan jarak jatuh
  track(p) {
    const pos = p.pos, l = this.last;
    if (p.jumped) { p.jumped = false; this.exhaust(p.sprinting ? S.exhaustion.sprintJump : S.exhaustion.jump); }
    if (p.headBumped) { p.headBumped = false; this.exhaust(S.exhaustion.headBump); } // lompat di bawah blok: kepala terbentur = lebih terkuras
    if (this.hasLast) {
      const dx = pos[0] - l[0], dy = pos[1] - l[1], dz = pos[2] - l[2];
      if (Math.hypot(dx, dy, dz) > TELEPORT) this.fall = 0;
      else {
        if (p.flying) this.fall = 0;
        else {
          if (dy < 0) this.fall -= dy;
          if (p.bedLand) { const m = p.bedLand; p.bedLand = 0; this.land(m); }   // mendarat di bed (pantul/jongkok)
          else if (p.onGround) this.land(1);
        }
        // Jalan juga menguras lapar (lebih sedikit dari lari). Dihitung juga saat di udara: lari/jalan + lompat beruntun tidak lolos dari lapar
        if (!p.flying) this.exhaust((p.sprinting ? S.exhaustion.sprintPerMeter : S.exhaustion.walkPerMeter) * Math.hypot(dx, dz));
      }
    }
    l[0] = pos[0]; l[1] = pos[1]; l[2] = pos[2];
    this.hasLast = true;
  }

  // mul = pengali luka jatuh (Java causeFallDamage: ceil((jarak - 3) x pengali)); bed = 0,5
  land(mul = 1) {
    const over = this.fall - S.safeFall;
    this.fall = 0;
    if (S.fallDamage && over > 0.001) this.damage(Math.max(1, Math.ceil(over * mul)), "fall");
  }

  // Satu tick game (FoodData.tick)
  tick() {
    this.ticks++;
    const E = S.exhaustion, R = S.regen;
    if (this.exhaustion > E.threshold) {
      this.exhaustion -= E.threshold;
      if (this.saturation > 0) this.saturation = Math.max(this.saturation - 1, 0);
      else if (S.difficulty !== "peaceful") this.setFood(this.food - 1);
    }
    const hurt = this.health < S.maxHealth;
    if (this.saturation > 0 && hurt && this.food >= S.maxFood) {
      if (++this.timer >= R.fastTicks) {
        const f = Math.min(this.saturation, 6);
        this.heal(f / 6);
        this.exhaust(f);
        this.timer = 0;
      }
    } else if (hurt && this.food >= R.slowFood) {
      if (++this.timer >= R.slowTicks) {
        this.heal(1);
        this.exhaust(R.slowExhaust);
        this.timer = 0;
      }
    } else if (this.food <= 0) {
      if (++this.timer >= R.starveTicks) {
        if (this.canStarve()) this.damage(1, "starve");
        this.timer = 0;
      }
    } else this.timer = 0;
  }

  // Kelaparan tidak membunuh di Easy (berhenti di 10 HP) dan Normal (berhenti di 1 HP); Hard bisa mati
  canStarve() {
    const h = this.health, d = S.difficulty;
    return h > 10 || d === "hard" || (h > 1 && d === "normal");
  }

  setFood(v) {
    const n = Math.max(0, Math.min(S.maxFood, v));
    if (n === this.food) return;
    this.food = n;
    if (this.saturation > n) this.saturation = n;
    this.version++;
  }

  exhaust(n) {
    if (this.active && n > 0) this.exhaustion = Math.min(S.exhaustion.cap, this.exhaustion + n);
  }

  blink(before, ticks) {
    this.blinkUntil = this.ticks + ticks;
    this.displayHealth = Math.ceil(before - 1e-6);
    this.displayUntil = this.ticks + S.blink.holdTicks;
    this.version++;
  }

  heal(n) {
    if (!this.active || n <= 0 || this.health >= S.maxHealth) return;
    const before = this.health;
    this.health = Math.min(S.maxHealth, before + n);
    this.blink(before, S.blink.healTicks);
  }

  // Luka n HP (key = kunci DeathMessages). Mati bila darah habis. Creative/Spectator tidak terluka.
  damage(n, key = "generic", exhaustion = 0) {
    if (!this.active || n <= 0) return false;
    const before = this.health;
    this.health = Math.max(0, before - n);
    this.blink(before, S.blink.hurtTicks);
    this.ctx.player.hurtTime = S.hurt.ticks;   // kamera goyang + badan/tangan memerah
    this.exhaust(exhaustion);
    if (this.health <= 0) this.ctx.death.kill(key);
    return true;
  }
}
