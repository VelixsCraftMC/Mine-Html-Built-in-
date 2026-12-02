import { DeathConfig as C } from "./config.js";
import { deathMessage } from "./death-messages.js";
import { isRemoved } from "./death-math.js";

// Status kematian pemain (ctx.death). Hanya data + alur: kill() -> animasi roboh (20 tick) -> asap -> Respawn.
// Tampilan ada di tempat lain: model di PlayerRenderer, asap di layer "poof", layar di screens/death.
// Penyebab kematian = kunci di death-messages.js, mis. ctx.death.kill("genericKill").
export class DeathState {
  constructor(ctx) {
    this.ctx = ctx;
    this.dead = false;
    this.time = 0;            // tick sejak mati (pecahan)
    this.message = "";        // pesan kematian Java, mis. "Steve fell out of the world"
    this.score = 0;
    this.poofPending = false; // true sekali saat animasi selesai (badan hilang, asap keluar)
  }

  // Badan sudah dihapus (setelah 20 tick)
  get removed() {
    return this.dead && isRemoved(this.time);
  }

  // Mematikan pemain. Mengembalikan false bila sudah mati.
  kill(key = "generic") {
    const c = this.ctx;
    if (this.dead || !c.screens) return false;
    if (c.sleep) c.sleep.wake(false);   // mati saat tidur: bangun dulu (layar sleep ditutup)
    this.dead = true;
    this.time = 0;
    this.poofPending = false;
    this.message = deathMessage(key, c.options.playerName);
    this.score = c.player.score | 0;

    const p = c.player;
    p.dead = true;
    p.deathTime = 0;
    p.flying = false;
    p.voidDeath = key === C.voidMessage; // mati di void: posisi dibekukan (lihat PlayerPhysics)
    this.releaseInput();

    c.chat.system(this.message, "white"); // Java menyiarkan pesan kematian ke chat
    c.screens.push("death", { message: this.message, score: this.score });
    // Layar chat ditutup setelah event saat ini selesai (kematian bisa datang dari command yang diketik di chat itu sendiri)
    if (c.screens.has("chat")) setTimeout(() => { if (this.ctx && this.ctx.screens) this.ctx.screens.close("chat"); }, 0);
    if (document.pointerLockElement) document.exitPointerLock(); // kursor bebas untuk menekan tombol
    return true;
  }

  // Tombol Respawn: kembali ke titik awal (hotbar tetap, seperti sebelumnya)
  respawn() {
    if (!this.dead) return;
    const c = this.ctx, p = c.player, blocks = c.world.get("blocks");
    const sp = C.spawn;
    p.pos[0] = sp.x; p.pos[2] = sp.z;
    p.pos[1] = blocks ? blocks.grid.surfaceY(sp.x, sp.z) : 0;
    const bed = c.sleep ? c.sleep.respawnSpot() : null;   // titik respawn bed (bila ada dan masih utuh)
    if (bed) { p.pos[0] = bed[0]; p.pos[1] = bed[1]; p.pos[2] = bed[2]; }
    p.vel[0] = p.vel[1] = p.vel[2] = 0;
    p.dead = false;
    p.voidDeath = false;
    p.deathTime = 0;
    p.flying = false;
    this.dead = false;
    this.time = 0;
    this.poofPending = false;
    if (c.vitals) c.vitals.reset(); // respawn: darah dan lapar penuh, XP hilang
    c.screens.close("death");
  }

  // Dipanggil layer "death" tiap frame dunia berjalan (membeku saat menu jeda)
  update(dtMs) {
    if (!this.dead) return;
    const before = this.time;
    this.time += dtMs / C.tickMs;
    this.ctx.player.deathTime = this.time;
    if (before < C.deathTicks && this.time >= C.deathTicks) this.poofPending = true;
  }

  consumePoof() {
    const v = this.poofPending;
    this.poofPending = false;
    return v;
  }

  // Semua input ditahan saat mati: arah, lompat, jongkok, lari, aksi sentuh/mouse
  releaseInput() {
    const c = this.ctx, m = c.move;
    m.setDirs(false, false, false, false);
    m.jump = m.sneak = m.sprint = m.flyToggle = false;
    c.touch.consumeAttack();
    c.touch.releaseMouse();
    if (c.desktop) c.desktop.releaseAll();
  }
}
