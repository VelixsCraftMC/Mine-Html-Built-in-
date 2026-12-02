import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { WorldConfig as W } from "./config.js";

const TEXTURE = "assets/entity/shadow.png";
const MAX_QUADS = 2048;
const FLOATS = 6;          // posisi 3 + uv 2 + alpha 1
const LIFT = 0.006;        // sedikit di atas permukaan blok agar tidak z-fight
const BASE_ALPHA = 0.5;    // kegelapan maksimum (Minecraft)
const MIN_LIGHT = 3;       // cahaya <= ini = tanpa bayangan

// Bayangan bulat di bawah entitas ala Minecraft: tiap blok di bawah lingkaran mendapat potongan quad di
// permukaannya, makin pudar bila entitas makin tinggi (hilang pada 2 x radius) dan makin gelap tempat.
export class EntityShadows {
  constructor(gl, grid, light) {
    this.gl = gl;
    this.grid = grid;
    this.light = light;
    this.program = ShaderPack.create(gl, "shadow");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), tex: loc("u_texture") };
    this.texture = TextureLoader.load(gl, TEXTURE, null, [0, 0, 0, 0]); // placeholder transparan = tanpa bayangan sampai termuat
    this.data = new Float32Array(MAX_QUADS * 6 * FLOATS);
    this.n = 0;
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  begin() {
    this.n = 0;
  }

  // (x, y, z) = titik kaki entitas, r = radius bayangan, strength = kekuatan (1 = pemain, 0,75 = item)
  add(x, y, z, r, strength = 1) {
    const g = this.grid, reach = 2 * r * strength;
    const x0 = Math.floor(x - r), x1 = Math.floor(x + r - 1e-6);
    const z0 = Math.floor(z - r), z1 = Math.floor(z + r - 1e-6);
    const yTop = Math.floor(y), yLow = Math.floor(y - reach);
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        let by = yTop;
        while (by >= yLow && by >= W.minY && !g.isFull(bx, by, bz)) by--;   // pintu / chest bukan lantai penuh: bayangan jatuh ke tanah di bawahnya
        if (by < yLow || by < W.minY) continue;
        const top = by + 1, dy = y - top;
        if (dy < -0.01 || g.isFull(bx, top, bz)) continue;      // kaki di dalam blok / sisi tertutup
        const lv = this.light.level(bx, top, bz);
        if (lv <= MIN_LIGHT) continue;
        const fade = strength - dy / (2 * r);
        if (fade <= 0) continue;
        this.quad(bx, top, bz, x, z, r, BASE_ALPHA * (lv / 15) * Math.min(1, fade));
      }
    }
  }

  quad(bx, top, bz, cx, cz, r, alpha) {
    if (this.n >= MAX_QUADS) return;
    const xa = Math.max(bx, cx - r), xb = Math.min(bx + 1, cx + r);
    const za = Math.max(bz, cz - r), zb = Math.min(bz + 1, cz + r);
    if (xb <= xa || zb <= za) return;
    const k = 1 / (2 * r), y = top + LIFT, d = this.data;
    let o = this.n++ * 6 * FLOATS;
    const put = (px, pz) => {
      d[o++] = px; d[o++] = y; d[o++] = pz;
      d[o++] = (px - (cx - r)) * k; d[o++] = (pz - (cz - r)) * k; d[o++] = alpha;
    };
    put(xa, za); put(xb, za); put(xb, zb);
    put(xa, za); put(xb, zb); put(xa, zb);
  }

  flush(camera) {
    if (this.n === 0) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.u.tex, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 6 * FLOATS);
    gl.drawArrays(gl.TRIANGLES, 0, this.n * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      gl.deleteBuffer(this.vbo);
      gl.deleteVertexArray(this.vao);
      TextureLoader.dispose(gl, this.texture);
      ShaderProgram.dispose(gl, this.program);
    }
    this.texture = null;
    this.gl = this.grid = this.light = this.data = this.program = null;
  }
}
