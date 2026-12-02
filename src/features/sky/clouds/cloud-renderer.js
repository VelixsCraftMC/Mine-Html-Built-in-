import { ShaderProgram } from "../../../shaders/RenderVulkan/shader-program.js";
import { GameClock } from "../../../core/clock/game-clock.js";
import { TextureLoader } from "../../../shaders/RenderVulkan/texture-loader.js";
import { FullscreenQuad } from "../../../shaders/RenderVulkan/fullscreen-quad.js";
import { ShaderPack } from "../../../shaders/shader-pack.js";

const TEXTURE = "assets/sky/clouds.png"; // 256x256, 1 piksel = 1 sel awan 12x12 blok
const CLOUD_Y = 128;                       // tinggi bidang awan (blok)
const PERIOD = 12 * 256;                   // satu putaran tekstur (blok)
const WIND = 0.6;                          // blok/detik (0,03 blok/tick ala Minecraft Java)

// Awan "fast" (datar): satu pass layar penuh tanpa geometri, murah untuk GPU Android.
export class CloudRenderer {
  constructor(glContext) {
    const gl = this.gl = glContext.getGL();
    this.u = {};
    this.time = null;
    this.loadProgram();
    this.unsubPack = ShaderPack.onChange(() => this.loadProgram());   // Shaders packs...: ganti pack tanpa mulai ulang
    this.bright = 1;
    this.quad = FullscreenQuad.create(gl);
    this.texture = TextureLoader.load(gl, TEXTURE, null, [0, 0, 0, 0]); // placeholder transparan = tanpa awan
    this.t0 = GameClock.now;
    this.visible = true;   // Video Settings > Clouds
    this.fade = [300, 650]; // awal dan akhir pudar (blok); Cloud Distance
  }

  loadProgram() {
    const gl = this.gl, old = this.program;
    this.program = ShaderPack.create(gl, "clouds");
    if (old) ShaderProgram.dispose(gl, old);
    const loc = n => gl.getUniformLocation(this.program, n);
    Object.assign(this.u, { inv: loc("u_invViewProj"), tex: loc("u_texture"), cam: loc("u_camPos"), cloud: loc("u_cloud"), bright: loc("u_bright"), tint: loc("u_tint"), fade: loc("u_fade") });
  }

  // Cloud Distance (chunk): <= 2 = Auto (bawaan 300..650 blok); selain itu pudar penuh di n x 16 blok
  setDistance(n) {
    if (n <= 2) { this.fade[0] = 300; this.fade[1] = 650; return; }
    this.fade[1] = n * 16;
    this.fade[0] = this.fade[1] * 0.46;
  }

  update(dt, ctx) {
    this.time = ctx.time;
    this.bright = ctx.time.cloudBrightness * ctx.time.voidDim;   // getCloudColor merah/hijau x void (pack mod lama hanya memakai ini)
  }

  render(camera) {
    const gl = this.gl, cam = camera.position;
    const height = CLOUD_Y - cam[1];
    if (!this.visible || !gl || !this.program || height <= 0) return; // kamera di atas awan: tidak digambar
    const wind = ((GameClock.now - this.t0) * 0.001 * WIND) % PERIOD; // tetap kecil agar presisi terjaga

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.u.tex, 0);
    gl.uniformMatrix4fv(this.u.inv, false, camera.getInvViewProj());
    gl.uniform3f(this.u.cam, cam[0], cam[1], cam[2]);
    ShaderPack.bind(gl, "clouds", this.program, { time: this.time });   // warna awan menurut cahaya langit (pack yang punya)
    gl.uniform2f(this.u.cloud, height, wind);
    gl.uniform1f(this.u.bright, this.bright);
    const t = this.time.cloud;
    gl.uniform3f(this.u.tint, 1, 1, t[2] / t[0]);   // biru relatif terhadap merah/hijau (senja: awan sedikit kebiruan)
    gl.uniform2f(this.u.fade, this.fade[0], this.fade[1]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    FullscreenQuad.draw(gl, this.quad);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (this.unsubPack) this.unsubPack();
    if (gl) {
      FullscreenQuad.dispose(gl, this.quad);
      TextureLoader.dispose(gl, this.texture);
      ShaderProgram.dispose(gl, this.program);
    }
    this.quad = this.texture = this.program = this.gl = null;
  }
}
