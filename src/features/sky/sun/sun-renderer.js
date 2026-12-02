import { ShaderProgram } from "../../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../../shaders/RenderVulkan/texture-loader.js";
import { FullscreenQuad } from "../../../shaders/RenderVulkan/fullscreen-quad.js";
import { ShaderPack } from "../../../shaders/shader-pack.js";

const TEXTURE = "assets/sky/sun.png";
const DISTANCE = 100;      // jarak billboard dari kamera (blok)
const HALF_SIZE = 30;      // setengah sisi billboard, seperti Minecraft (60 blok lebar)
const DEG = Math.PI / 180;
const HIDE_BELOW = -0.35;  // sin(elevasi) di bawah ini = jauh di bawah cakrawala, tidak digambar

// Matahari Minecraft: bergerak di bidang timur (+X) - barat (-X); elevasi 0 = cakrawala timur,
// 90 = zenith. Siklus siang/malam nanti cukup memanggil setElevation(derajat).
export class SunRenderer {
  constructor(glContext, elevation = 40) {
    const gl = this.gl = glContext.getGL();
    this.program = ShaderPack.create(gl, "sun");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), center: loc("u_center"),
      right: loc("u_right"), up: loc("u_up"), tex: loc("u_texture"), dim: loc("u_dim") };
    this.quad = FullscreenQuad.create(gl);
    // Placeholder hitam: sebelum/bila gagal dimuat, additive tidak menambah cahaya apa pun
    this.texture = TextureLoader.load(gl, TEXTURE, null, [0, 0, 0, 255]);
    this.sin = 0;
    this.cos = 1;
    this.dim = 1;      // 1 - tingkat hujan: matahari memudar tertutup awan
    this.dirty = true;
    this.visible = true;   // Video Settings > Sun/Moon
    this.setElevation(elevation);
  }

  update(dt, ctx) {
    this.dim = 1 - ctx.time.rain;
    if (ctx.time.sunElevation !== this.deg) this.setElevation(ctx.time.sunElevation);
  }

  setElevation(deg) {
    this.deg = deg;
    this.sin = Math.sin(deg * DEG);
    this.cos = Math.cos(deg * DEG);
    this.dirty = true;
  }

  render(camera) {
    const gl = this.gl;
    if (!gl || !this.program || !this.visible || this.sin < HIDE_BELOW || this.dim <= 0.004) return;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.u.tex, 0);
    gl.uniform1f(this.u.dim, this.dim);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    if (this.dirty) { // uniform arah hanya diunggah saat elevasi berubah
      this.dirty = false;
      gl.uniform3f(this.u.center, this.cos * DISTANCE, this.sin * DISTANCE, 0);
      gl.uniform3f(this.u.right, 0, 0, HALF_SIZE);
      gl.uniform3f(this.u.up, -this.sin * HALF_SIZE, this.cos * HALF_SIZE, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    FullscreenQuad.draw(gl, this.quad);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      FullscreenQuad.dispose(gl, this.quad);
      TextureLoader.dispose(gl, this.texture);
      ShaderProgram.dispose(gl, this.program);
    }
    this.quad = this.texture = this.program = this.gl = null;
  }
}
