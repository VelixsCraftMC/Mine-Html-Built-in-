import { SunRenderer } from "../../features/sky/sun/sun-renderer.js";

export default { id: "sun", pass: "background", order: 10, create: ctx => new SunRenderer(ctx.glContext) };
