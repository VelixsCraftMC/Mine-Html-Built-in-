import { PlayerRenderer } from "../../features/player/player-renderer.js";
import { PlayerPhysics } from "../../features/movement/physics.js";
import { ViewBob } from "../../features/movement/view-bob.js";
import { MoveInput } from "../../features/movement/move-input.js";
import { cameraRoll } from "../../features/death/death-math.js";
import { hurtRoll } from "../../features/survival/hurt.js";

// Pemain: arah pandang (geser layar), fisika gerak, view bobbing, lalu gambar model/tangan.
class PlayerLayer {
  constructor(ctx) {
    this.ctx = ctx;
    this.renderer = new PlayerRenderer(ctx.glContext, ctx.options);
    this.renderer.applyProfile(ctx.profile);   // tipe lengan, skin, dan jubah dari profil; berubah langsung saat screen Skin dipakai
    this.unsub = ctx.profile.onChange(p => this.renderer.applyProfile(p));
    this.physics = new PlayerPhysics(ctx.world.getGround, ctx.world.getCollider); // tanah + tabrakan blok disuplai World
    this.noInput = new MoveInput(); // mati: fisika tetap jalan (jatuh, meluncur) tapi tanpa input
  }

  update(dtMs, ctx) {
    const s = ctx.player, fc = ctx.freecam, fl = ctx.freelock;
    if (fc) fc.update(dtMs);
    if (fl) fl.update(dtMs);
    const free = !!fc && fc.driving();   // Free Cam bebas: geseran, d-pad, dan serang mengendalikan kamera, karakter diam
    const orbit = !!fl && fl.on;         // Free Lock: geseran memutar kamera mengelilingi karakter; arah karakter tetap, gerak + serang tetap ke karakter
    const { dx, dy } = ctx.look.consumeDelta();
    if (free) { fc.rotate(dx, dy); ctx.action.consumeAttack(); s.aimBlock = false; }
    else if (orbit) { if (dx !== 0 || dy !== 0) fl.rotate(dx, dy); }
    else if ((dx !== 0 || dy !== 0) && !s.dead && !s.sleeping) ctx.camera.rotate(dx, dy); // mati / tidur: kamera terkunci
    ctx.camera.smooth(dtMs);
    if (s.sleeping) { s.vel[0] = s.vel[1] = s.vel[2] = 0; s.moving = false; s.onGround = true; }   // berbaring di bed: tanpa fisika, posisi diatur ctx.sleep
    else this.physics.update(s, s.dead || free ? this.noInput : ctx.move, ctx.camera.yaw, dtMs);
    ctx.camera.setRoll(s.dead ? cameraRoll(s.deathTime) : hurtRoll(s.hurtTime)); // mati: kamera miring; terluka: kamera bergoyang (bobHurt Java)
    // FOV melebar saat lari dan terbang, menyusul halus (seperti Minecraft)
    ctx.camera.setFovTarget((s.sprinting ? 1.15 : 1) * (s.flying ? 1.1 : 1));
    ctx.camera.stepFov(dtMs);
    ViewBob.update(ctx.player, dtMs, ctx.options.controls.viewBobbing);
  }

  render(camera) {
    const c = this.ctx;
    const blocks = c.world.get("blocks");
    // Karakter ikut gelap-terang: cahaya sel pemain (langit/gua) x kecerahan waktu hari, kurva yang sama dengan blok
    const z = c.zoom;   // Hand in Zoom OFF: tangan hilang selama zoom (masuk sampai animasi keluar selesai)
    this.renderer.hideHand = !!c.scopeView || (!c.options.controls.zoomHand && !!z && (z.on || z.mag > 1.001));   // scopeView: sedang membidik (mod), tangan + benda disembunyikan
    this.renderer.setLight((blocks ? blocks.entityLight : 1) * c.time.brightness);
    // animasi pukul mengikuti input sentuh; blok terpilih di hotbar menggantikan lengan
    this.renderer.render(camera, c.action, c.player, blocks ? blocks.held : null, blocks ? blocks.heldOff : null);
  }

  dispose() {
    this.unsub();
    this.renderer.dispose();
    this.renderer = this.physics = this.noInput = this.ctx = this.unsub = null;
  }
}

export default { id: "player", pass: "scene", order: 100, create: ctx => new PlayerLayer(ctx) };
