import { MoonRenderer } from "../../features/sky/moon/moon-renderer.js";

export default { id: "moon", pass: "background", order: 11, create: ctx => new MoonRenderer(ctx.glContext) };
