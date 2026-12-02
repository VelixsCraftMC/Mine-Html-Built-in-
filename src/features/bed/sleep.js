import { SleepConfig as C, BedText as T, DX, DZ, FOOT, HEAD, BED_HEIGHT, cw } from "./bed-config.js";
import { SleepOverlay } from "./sleep-overlay.js";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Tidur di bed (ctx.sleep), aturan Java Edition (https://minecraft.wiki/w/Bed):
//   klik bed -> titik respawn diset ("Respawn point set"); siang = pesan title bar "You can sleep only at night..."; malam = berbaring,
//   layar gelap 100 tick (5 detik), lalu malam dilewati (jam ke pagi, hujan reda) dan pemain bangun. Layar "sleep" (chat terbuka + Leave Bed)
//   menutup = bangun. Pemain bangun di samping bed (findStandUpPosition). Kamera terkunci menghadap kaki bed.
// Data pemain: player.sleeping (true selama berbaring), player.sleepFacing, player.sleepPos (posisi kaki model berbaring).
export class SleepState {
  constructor(ctx) {
    this.ctx = ctx;
    this.grid = null;
    this.beds = null;
    this.spawn = null;          // { x, y, z } sel head bed titik respawn, atau null (titik awal dunia)
    this.head = null;           // sel head bed yang sedang ditiduri
    this.ticks = 0;             // 0..100 saat tidur; 100..110 = memudar setelah bangun (Player.sleepCounter)
    this.overlay = new SleepOverlay();
  }

  // Dipasang layer blok: grid dan BedStore dunia
  attach(grid, beds) {
    this.grid = grid;
    this.beds = beds;
  }

  detach() {
    if (this.ctx && this.ctx.player.sleeping) this.wake(false);
    this.grid = this.beds = null;
  }

  // ---------- aturan ----------

  // Level.isNight(): skyDarken >= 4 (hujan menggelapkan langit, jadi tidur boleh mulai lebih awal). Petir belum ada di game ini.
  isNight() {
    const t = this.ctx.time, rain = this.ctx.weather.rain;
    const d2 = 0.5 + 2 * clamp(Math.cos(t.celestial * TAU), -0.25, 0.25);
    return Math.trunc((1 - d2 * (1 - rain * 5 / 16)) * 11) >= 4;
  }

  // Pemain dalam jangkauan salah satu bagian bed (ServerPlayer.bedInRange)
  inRange(head) {
    const p = this.ctx.player.pos, f = head.facing;
    const near = (x, z) => Math.abs(p[0] - x) <= C.rangeXZ && Math.abs(p[1] - head.y) <= C.rangeY && Math.abs(p[2] - z) <= C.rangeXZ;
    return near(head.x, head.z) || near(head.x - DX[f], head.z - DZ[f]);
  }

  // Ruang di atas bed tertutup blok padat (ServerPlayer.bedBlocked)
  blocked(head) {
    const g = this.grid, f = head.facing;
    return g.isSolid(head.x, head.y + 1, head.z) || g.isSolid(head.x - DX[f], head.y + 1, head.z - DZ[f]);
  }

  // Sel tempat berdiri di samping bed (BedBlock.findStandUpPosition): samping head, samping foot, ujung foot, ujung head, lalu diagonal.
  // Sel harus kosong dua blok ke atas dengan lantai padat; mencoba setinggi bed, satu di bawah, satu di atas. null bila tidak ada.
  standUp(head) {
    const g = this.grid, f = head.facing, s = cw(f), hx = head.x, hz = head.z, fx = hx - DX[f], fz = hz - DZ[f];
    const px = DX[s], pz = DZ[s];
    const cells = [[hx + px, hz + pz], [hx - px, hz - pz], [fx + px, fz + pz], [fx - px, fz - pz], [fx - DX[f], fz - DZ[f]], [hx + DX[f], hz + DZ[f]],
      [fx - DX[f] + px, fz - DZ[f] + pz], [fx - DX[f] - px, fz - DZ[f] - pz], [hx + DX[f] + px, hz + DZ[f] + pz], [hx + DX[f] - px, hz + DZ[f] - pz]];
    for (const dy of [0, -1, 1]) {
      const y = head.y + dy;
      for (const [x, z] of cells) {
        if (!g.inRange(x, y, z) || g.isSolid(x, y, z) || g.isSolid(x, y + 1, z) || !g.isSolid(x, y - 1, z)) continue;
        return [x + 0.5, y, z + 0.5];
      }
    }
    return null;
  }

  // ---------- klik bed ----------

  // Klik kanan pada bed di (x, y, z). true = ditangani (jangan memasang blok). Jongkok = tetap memasang blok (Java).
  use(x, y, z) {
    const ctx = this.ctx, p = ctx.player, bed = this.beds && this.beds.at(x, y, z);
    if (!bed) return false;
    if (ctx.move.sneak || p.sneaking) return false;
    const head = this.beds.headOf(bed);
    if (!head) return true;                        // bed tanpa pasangan (hasil /setblock): tidak bisa ditiduri
    if (p.sleeping || p.dead || p.spectator) return true;
    if (!this.inRange(head)) { ctx.titlebar.show(T.tooFar); return true; }
    if (this.blocked(head)) { ctx.titlebar.show(T.obstructed); return true; }
    this.setSpawn(head);
    if (!this.isNight()) { ctx.titlebar.show(T.notNow); return true; }
    this.start(head);
    return true;
  }

  setSpawn(head) {
    const s = this.spawn;
    if (s && s.x === head.x && s.y === head.y && s.z === head.z) return;
    this.spawn = { x: head.x, y: head.y, z: head.z };
    this.ctx.chat.system(T.spawnSet, "white");
  }

  // Titik respawn untuk DeathState.respawn: [x, y, z] di samping bed, atau null (bed hilang / tertutup / belum diset)
  respawnSpot() {
    const s = this.spawn;
    if (!s) return null;
    const bed = this.beds && this.beds.at(s.x, s.y, s.z), head = bed ? this.beds.headOf(bed) : null;
    const spot = head && !this.blocked(head) ? this.standUp(head) : null;
    if (!spot) { this.spawn = null; this.ctx.chat.system(T.homeMissing, "white"); }
    return spot;
  }

  // ---------- tidur ----------

  start(head) {
    const ctx = this.ctx, p = ctx.player, f = head.facing;
    this.head = { x: head.x, y: head.y, z: head.z, facing: f };
    this.ticks = 0;
    p.sleeping = true;
    p.sleepFacing = f;
    // Kepala (mata) di dekat headboard; badan berbaring memanjang ke arah kaki. Model digambar dari kaki: kaki = kepala - bodyLength searah head.
    const hx = head.x + 0.5 + DX[f] * C.bodyShift, hz = head.z + 0.5 + DZ[f] * C.bodyShift, y = head.y + C.bodyY;
    p.pos[0] = hx; p.pos[1] = y; p.pos[2] = hz;
    p.sleepPos = [hx - DX[f] * C.bodyLength, y, hz - DZ[f] * C.bodyLength];
    p.vel[0] = p.vel[1] = p.vel[2] = 0;
    p.flying = false; p.sneaking = p.sprinting = p.crouch = p.moving = false;
    p.sneakAmt = 0; p.onGround = true;
    p.eye = C.eye;
    const yaw = ((f + 2) & 3) * Math.PI / 2;       // menghadap kaki bed (Camera.setup: yaw bed - 180)
    const cam = ctx.camera;
    cam.yaw = cam.targetYaw = yaw;
    cam.pitch = cam.targetPitch = 0;
    ctx.death.releaseInput();
    if (ctx.screens.has("chat")) ctx.screens.close("chat");
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    ctx.screens.push("sleep");
  }

  // Bangun. stand = true: berdiri di samping bed. Menutup layar sleep (yang bila ditutup sendiri memanggil wake lagi: dijaga sleeping).
  wake(stand = true) {
    const ctx = this.ctx, p = ctx.player;
    if (!p.sleeping) return;
    p.sleeping = false;
    p.sleepPos = null;
    const h = this.head;
    this.head = null;
    this.ticks = Math.max(this.ticks, C.sleepTicks);   // memudarkan layar gelap (setelah 100 tick: 10 tick fade)
    if (this.ticks >= C.sleepTicks + C.fadeOutTicks) this.ticks = 0;
    if (h && stand) {
      const spot = this.standUp(h);
      if (spot) { p.pos[0] = spot[0]; p.pos[1] = spot[1]; p.pos[2] = spot[2]; }
      else { p.pos[0] = h.x + 0.5; p.pos[1] = h.y + BED_HEIGHT; p.pos[2] = h.z + 0.5; }
    }
    p.vel[0] = p.vel[1] = p.vel[2] = 0;
    if (ctx.screens) ctx.screens.close("sleep");
  }

  // Dipanggil layer blok tiap frame dunia berjalan (membeku saat jeda)
  update(dtMs) {
    const ctx = this.ctx, p = ctx.player, dt = dtMs / C.tickMs;
    if (p.sleeping) {
      const h = this.head, bed = this.beds && h ? this.beds.at(h.x, h.y, h.z) : null;
      if (!bed || bed.part !== HEAD || p.dead || p.hurtTime > 0 || !this.isNight()) { this.wake(!!bed); }   // bed hilang / terluka / pagi: bangun
      else {
        this.ticks = Math.min(C.sleepTicks, this.ticks + dt);
        if (this.ticks >= C.sleepTicks) this.skipNight();
      }
    } else if (this.ticks > 0) {
      this.ticks += dt;                            // memudar 10 tick setelah bangun
      if (this.ticks >= C.sleepTicks + C.fadeOutTicks) this.ticks = 0;
    }
    const f = this.ticks <= C.sleepTicks ? this.ticks / C.sleepTicks : 1 - (this.ticks - C.sleepTicks) / C.fadeOutTicks;
    this.overlay.set(f);
  }

  // Semua pemain tidur cukup lama: jam ke pagi berikutnya (bila siklus siang menyala), hujan reda (bila siklus cuaca menyala), pemain bangun
  skipNight() {
    const ctx = this.ctx, t = ctx.time;
    if (t.running) t.add(24000 - t.timeOfDay);
    if (ctx.weather.cycle && ctx.weather.raining) ctx.weather.setClear();
    this.wake(true);
  }

  dispose() {
    this.overlay.dispose();
    this.ctx = this.grid = this.beds = null;
  }
}
