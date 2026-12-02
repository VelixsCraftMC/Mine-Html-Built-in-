import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { FullscreenQuad } from "../../shaders/RenderVulkan/fullscreen-quad.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { SkyConfig as S } from "./config.js";

// Hanya gradasi langit. Matahari, awan, dan lapisan langit lain adalah layer dunia sendiri (world/layers).
export class SkyRenderer {
  // fogEnd: fungsi jarak render (blok) saat ini (FogEnd blok); dipanggil tiap frame agar gradasi ikut Render Distance
  constructor(glContext, time = null, fogEnd = null) {
    this.time = time;
    this.fogEnd = fogEnd;
    this.gl = glContext.getGL();
    this.loadProgram();
    this.unsubPack = ShaderPack.onChange(() => this.loadProgram());   // Shaders packs...: ganti pack tanpa mulai ulang
    this.enabled = true;    // Video Settings > Sky: mati = satu warna datar (warna kabut)
    this.gradient = true;   // Video Settings > Gradients Sky: mati = langit satu warna, tanpa pita cakrawala
    this.quad = FullscreenQuad.create(this.gl);
  }

  loadProgram() {
    const gl = this.gl, old = this.program;
    this.program = ShaderPack.create(gl, "sky");
    if (old) ShaderProgram.dispose(gl, old);
    const loc = n => gl.getUniformLocation(this.program, n);
    this.uInvViewProjLoc = loc("u_invViewProj");
    this.uSky = loc("u_sky");
    this.uFog = loc("u_fog");
    this.uRate = loc("u_rate");
    this.uVoid = loc("u_void");
    this.uGrad = loc("u_grad");
    this.uVoidColor = loc("u_voidColor");
  }

  render(camera) {
    const gl = this.gl;
    if (!gl || !this.program) return;

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uInvViewProjLoc, false, camera.getInvViewProj());
    const fog = this.time ? this.time.fogFor(-camera.viewMatrix[2]) : S.fog;   // kabut condong ke warna fajar/senja saat menghadap matahari
    gl.uniform3fv(this.uSky, this.enabled ? (this.time ? this.time.skyColor() : S.sky) : fog);
    gl.uniform3fv(this.uFog, fog);
    gl.uniform1f(this.uGrad, this.enabled && this.gradient ? 1 : 0);
    // Jarak kubah tidak boleh lebih pendek dari domeFogEnd (Java: render distance 12 = 192 blok). Di HP render distance kecil (4 chunk = 48 blok)
    // membuat kabut pucat menutupi sampai zenith dan gradasi hilang. Warna di cakrawala tetap warna kabut, jadi tepi blok tetap menyatu.
    const range = Math.max(this.fogEnd ? this.fogEnd() : 0, S.domeFogEnd, S.domeHeight);
    gl.uniform1f(this.uRate, S.domeHeight / range);
    gl.uniform1f(this.uVoid, this.time ? this.time.voidDisc : 0);
    gl.uniform3fv(this.uVoidColor, this.time ? this.time.voidDiscColor() : S.sky);
    FullscreenQuad.draw(gl, this.quad);
  }

  dispose() {
    const gl = this.gl;
    if (this.unsubPack) this.unsubPack();
    if (gl) {
      FullscreenQuad.dispose(gl, this.quad);
      ShaderProgram.dispose(gl, this.program);
    }
    this.quad = null;
    this.program = null;
    this.gl = null;
  }
}
