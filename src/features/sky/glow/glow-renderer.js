import { ShaderProgram } from "../../../shaders/RenderVulkan/shader-program.js";
import { ShaderPack } from "../../../shaders/shader-pack.js";

const SEGMENTS = 16;
const MIN_ALPHA = 0.003;

// Kipas: pusat + SEGMENTS+1 titik cincin. Per titik: x, y, z, fade. y cincin dikali alpha di shader.
function buildFan() {
  const v = [100, 0, 0, 1];
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = (i / SEGMENTS) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
    v.push(c * 120, c * 40, s * 120, 0);
  }
  return new Float32Array(v);
}

// Cahaya oranye di cakrawala saat fajar dan senja (warna, kekuatan, dan sisi dari ctx.time.glow / glowSide).
export class GlowRenderer {
  constructor(glContext) {
    const gl = this.gl = glContext.getGL();
    this.program = ShaderPack.create(gl, "glow");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), side: loc("u_side"), alpha: loc("u_alpha"), color: loc("u_color") };
    const data = buildFan();
    this.count = data.length / 4;
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.color = new Float32Array(4);
    this.side = 1;
    this.visible = true;   // Video Settings > Flash Sky (cahaya fajar/senja)
  }

  update(dt, ctx) {
    this.color.set(ctx.time.glow);
    this.side = ctx.time.glowSide;
  }

  render(camera) {
    const gl = this.gl, c = this.color;
    if (!gl || !this.program || !this.visible || c[3] < MIN_ALPHA) return;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.uniform1f(this.u.side, this.side);
    gl.uniform1f(this.u.alpha, c[3]);
    gl.uniform4f(this.u.color, c[0], c[1], c[2], c[3]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, this.count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      gl.deleteBuffer(this.vbo);
      gl.deleteVertexArray(this.vao);
      ShaderProgram.dispose(gl, this.program);
    }
    this.vbo = this.vao = this.program = this.gl = null;
  }
}
