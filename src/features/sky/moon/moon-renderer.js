import { ShaderProgram } from "../../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../../shaders/RenderVulkan/texture-loader.js";
import { FullscreenQuad } from "../../../shaders/RenderVulkan/fullscreen-quad.js";
import { ShaderPack } from "../../../shaders/shader-pack.js";
import { TimeConfig } from "../../time/config.js";

const DIR = "assets/sky/moon/";
const DISTANCE = 100;
const HALF_SIZE = 20;      // bulan lebih kecil dari matahari (Minecraft: 20 vs 30)
const DEG = Math.PI / 180;
const HIDE_BELOW = -0.35;

// Bulan 8 fase; fase = hari ke-N mod 8 (ctx.time.moonPhase). Berlawanan arah dengan matahari.
export class MoonRenderer {
  constructor(glContext) {
    const gl = this.gl = glContext.getGL();
    this.program = ShaderPack.create(gl, "sun");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), center: loc("u_center"),
      right: loc("u_right"), up: loc("u_up"), tex: loc("u_texture"), dim: loc("u_dim") };
    this.quad = FullscreenQuad.create(gl);
    this.textures = TimeConfig.moonPhases.map(n => TextureLoader.load(gl, `${DIR}${n}.png`, null, [0, 0, 0, 255]));
    this.phase = 0;
    this.elevation = 220;
    this.dim = 1;      // 1 - tingkat hujan
    this.visible = true;   // Video Settings > Sun/Moon
  }

  update(dt, ctx) {
    this.dim = 1 - ctx.time.rain;
    this.phase = ctx.time.moonPhase;
    this.elevation = ctx.time.moonElevation;
  }

  render(camera) {
    const gl = this.gl;
    if (!gl || !this.program || !this.visible || this.dim <= 0.004) return;
    const s = Math.sin(this.elevation * DEG), c = Math.cos(this.elevation * DEG);
    if (s < HIDE_BELOW) return;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[this.phase]);
    gl.uniform1i(this.u.tex, 0);
    gl.uniform1f(this.u.dim, this.dim);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.uniform3f(this.u.center, c * DISTANCE, s * DISTANCE, 0);
    gl.uniform3f(this.u.right, 0, 0, HALF_SIZE);
    gl.uniform3f(this.u.up, -s * HALF_SIZE, c * HALF_SIZE, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    FullscreenQuad.draw(gl, this.quad);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      FullscreenQuad.dispose(gl, this.quad);
      this.textures.forEach(t => TextureLoader.dispose(gl, t));
      ShaderProgram.dispose(gl, this.program);
    }
    this.quad = this.textures = this.program = this.gl = null;
  }
}
