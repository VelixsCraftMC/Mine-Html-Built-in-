import { PoofParticles } from "../../features/death/poof-particles.js";
import { BlockLight } from "../../features/blocks/block-light.js";

// Asap saat badan pemain hilang setelah mati. Layer "death" memanggil burst(); digambar setelah blok dan pemain.
export default {
  id: "poof",
  pass: "scene",
  order: 105,
  create(ctx) {
    const blocks = () => ctx.world && ctx.world.get("blocks");
    const env = {
      isSolid: (x, y, z) => { const b = blocks(); return b ? b.grid.isSolid(x, y, z) : false; },
      // cahaya sel x kecerahan waktu hari (kurva yang sama dengan blok dan karakter)
      light: (x, y, z) => { const b = blocks(); return (b ? BlockLight.brightness(b.light.level(x, y, z)) : 1) * ctx.time.brightness; }
    };
    return new PoofParticles(ctx.glContext.getGL(), env);
  }
};
