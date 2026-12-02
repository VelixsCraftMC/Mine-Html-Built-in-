import { GlowRenderer } from "../../features/sky/glow/glow-renderer.js";

// Cahaya fajar/senja: setelah langit (0), sebelum bintang (5), matahari (10), dan bulan (11).
export default { id: "glow", pass: "background", order: 4, create: ctx => new GlowRenderer(ctx.glContext) };
