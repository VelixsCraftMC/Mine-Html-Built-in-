import { RainEffects } from "../../features/weather/rain-effects.js";
import { BlockLight } from "../../features/blocks/block-light.js";

// Hujan dan percikannya. order 90 = setelah blok (50) dan sebelum pemain (100): tangan orang pertama membersihkan depth sesudahnya,
// jadi hujan harus digambar selagi depth dunia masih utuh (garis hujan tidak tembus dinding).
export default {
  id: "rain",
  pass: "scene",
  order: 90,
  create(ctx) {
    const radius = Math.round(ctx.options.weatherRadius);   // option.json -> weatherRadius (0 = tanpa hujan)
    if (!(radius > 0)) return {};
    const blocks = () => ctx.world && ctx.world.get("blocks");
    const env = {
      topAt: (x, z) => { const b = blocks(); return b ? b.grid.topAt(x, z) : -1; },
      isSolid: (x, y, z) => { const b = blocks(); return b ? b.grid.isSolid(x, y, z) : false; },
      light: (x, y, z) => { const b = blocks(); return (b ? BlockLight.brightness(b.light.level(x, y, z)) : 1) * ctx.time.brightness; },
      brightness: () => ctx.time.brightness
    };
    return new RainEffects(ctx, radius, env);
  }
};
