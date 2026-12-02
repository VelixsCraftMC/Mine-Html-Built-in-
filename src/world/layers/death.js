// Menjalankan jam kematian (ctx.death) tiap frame dunia berjalan; saat badan hilang memunculkan asap.
// order 60 = sebelum layer pemain (100), jadi fisika dan pose frame ini sudah memakai status terbaru.
export default {
  id: "death",
  pass: "scene",
  order: 60,
  create: ctx => ({
    update(dtMs) {
      const d = ctx.death;
      d.update(dtMs);
      if (d.consumePoof()) {
        const poof = ctx.world.get("poof"), p = ctx.player.pos;
        if (poof) poof.burst(p[0], p[1], p[2]);
      }
    }
  })
};
