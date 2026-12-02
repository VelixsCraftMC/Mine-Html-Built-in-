import { StarRenderer } from "../../features/sky/stars/star-renderer.js";

// Bintang malam: digambar setelah langit (0) dan sebelum matahari (10) / bulan (11) / awan (20).
export default { id: "stars", pass: "background", order: 5, create: ctx => new StarRenderer(ctx.glContext) };
