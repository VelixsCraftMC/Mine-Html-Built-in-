import { MobStore, MobRenderer } from "../../features/mobs/index.js";
import { BlockLight } from "../../features/blocks/block-light.js";
import { SpriteParticles } from "../../features/effects/sprite-particles.js";

const HEART = "assets/textures/particle/damage.png";
const CRIT = "assets/textures/particle/critical_hit.png";

// Mob (ayam, ...): tick AI + fisika di update, gambar di render. Butuh layer blocks (grid, cahaya, bayangan); digambar sesudahnya, sebelum pemain.
// Efek pukulan: hati (tiap kena) dan X critical (saat critical hit), asap poof saat mob mati (layer "poof").
class MobLayer {
  constructor(ctx) {
    this.ctx = ctx;
    this.blocks = ctx.world.get("blocks");
    this.store = new MobStore(ctx, this.blocks.grid);
    const gl = ctx.glContext.getGL();
    this.renderer = new MobRenderer(gl);
    this.hearts = new SpriteParticles(gl, { texture: HEART, max: 64, life: 16, size: 0.12, speed: 0.02, up: 0.06, drag: 0.85 });
    this.crits = new SpriteParticles(gl, { texture: CRIT, max: 64, life: 10, size: 0.16, speed: 0.1, up: 0, drag: 0.8 });
    this.lightOf = m => BlockLight.brightness(this.blocks.light.level(Math.floor(m.x), Math.floor(m.y + m.height / 2), Math.floor(m.z))) * this.ctx.time.brightness;
    this.store.fx = {
      hit: (m, x, y, z, crit) => {
        this.hearts.spawn(m.x, m.y + m.height + 0.15, m.z, 2, 0.15);   // hati di atas kepala
        if (crit) this.crits.spawn(x, y, z, 4, 0.1);                    // X di titik kena
      },
      poof: (x, y, z) => {
        const poof = ctx.world && ctx.world.get("poof");
        if (poof) poof.burst(x, y, z);
      }
    };
    ctx.mobs = this.store;       // dipakai BlockInteraction (spawn egg, pukulan) dan command kill/tp/summon
    this.blocks.mobs = this.store;   // bayangan bulat digambar oleh layer blocks
  }

  update(dtMs) {
    this.store.update();
    this.hearts.update(dtMs);
    this.crits.update(dtMs);
  }

  render(camera) {
    this.renderer.render(camera, this.store, this.lightOf);
    this.crits.render(camera);
    this.hearts.render(camera);
  }

  dispose() {
    this.ctx.mobs = null;
    if (this.blocks) this.blocks.mobs = null;
    this.renderer.dispose();
    this.hearts.dispose();
    this.crits.dispose();
    this.store.dispose();
    this.ctx = this.blocks = this.store = this.renderer = this.hearts = this.crits = null;
  }
}

export default { id: "mobs", pass: "scene", order: 60, create: ctx => new MobLayer(ctx) };
