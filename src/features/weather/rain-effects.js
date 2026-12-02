import { RainRenderer } from "./rain-renderer.js";
import { RainParticles } from "./rain-particles.js";

// Efek hujan = garis hujan (RainRenderer) + percikan di tanah (RainParticles), keduanya dalam radius cuaca R blok dari kamera.
// Tingkat hujan 0..1 dibaca dari ctx.weather; hujan 0 = tidak ada yang digambar dan tidak ada percikan baru (sisa percikan habis sendiri).
// env = { topAt(x, z), isSolid(x, y, z), light(x, y, z), brightness() } dari layer "rain" (satu-satunya tempat yang tahu soal blok).
export class RainEffects {
  constructor(ctx, radius, env) {
    this.ctx = ctx;
    this.radius = radius;
    const gl = ctx.glContext.getGL();
    this.strips = new RainRenderer(gl, radius, env);
    this.splash = new RainParticles(gl, env);
  }

  update(dtMs, ctx) {
    this.splash.update(dtMs, ctx.camera.position, ctx.weather.rain, this.radius);
  }

  render(camera) {
    this.strips.render(camera, this.ctx.weather.rain);
    this.splash.render(camera);
  }

  dispose() {
    this.strips.dispose();
    this.splash.dispose();
    this.ctx = this.strips = this.splash = null;
  }
}
