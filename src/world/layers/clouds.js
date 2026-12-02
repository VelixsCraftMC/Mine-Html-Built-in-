import { CloudRenderer } from "../../features/sky/clouds/cloud-renderer.js";

export default { id: "clouds", pass: "background", order: 20, create: ctx => new CloudRenderer(ctx.glContext) };
