import { SkyRenderer } from "../../features/sky/sky-renderer.js";
import { FogEnd } from "../../features/blocks/config.js";

// Gradasi langit (dasar semua lapisan langit). Jarak render dibaca tiap frame (FogEnd = live binding) agar kubah ikut Render Distance (dengan batas bawah SkyConfig.domeFogEnd supaya langit tidak pucat di HP).
export default { id: "sky", pass: "background", order: 0, create: ctx => new SkyRenderer(ctx.glContext, ctx.time, () => FogEnd) };
