import { ShaderPack } from "../../shaders/shader-pack.js";
import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";

const TICK_MS = 50;
const FLOATS = 8;                  // posisi 3 + uv 2 + warna 3
const PER_PARTICLE = 6 * FLOATS;
const CORNERS = [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]];   // [dx, dy, u, v] tiap sudut quad
const ORDER = [0, 1, 2, 0, 2, 3];
const rnd = () => Math.random() * 2 - 1;

// Partikel sprite tunggal (satu gambar kecil, mis. 8 x 8) yang selalu menghadap kamera. Dipakai untuk partikel pukulan:
// hati kerusakan (damage.png) dan kilatan X critical hit (critical_hit.png). Warna penuh (tanpa cahaya sel, seperti
// partikel Java yang terang), tanpa blend (alpha-test). Gerak per tick: posisi += kecepatan, kecepatan x drag.
//   opt.texture  url gambar sprite          opt.max    jumlah partikel sekaligus
//   opt.life     umur (tick)                opt.size   setengah sisi quad (blok)
//   opt.speed    kecepatan acak mendatar (blok/tick)   opt.up  dorongan naik awal (blok/tick)   opt.drag  pengali kecepatan per tick
export class SpriteParticles {
  constructor(gl, opt) {
    this.gl = gl;
    this.opt = Object.assign({ max: 64, life: 12, size: 0.12, speed: 0.05, up: 0, drag: 0.9 }, opt);
    this.p = Array.from({ length: this.opt.max }, () => ({
      alive: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1
    }));
    this.next = 0;
    this.acc = 0;
    this.data = new Float32Array(this.opt.max * PER_PARTICLE);
    this.program = ShaderPack.create(gl, "particle");
    this.u = {
      vp: gl.getUniformLocation(this.program, "u_viewProj"),
      tex: gl.getUniformLocation(this.program, "u_texture")
    };
    this.tex = TextureLoader.load(gl, this.opt.texture, null, [0, 0, 0, 0]);   // transparan sampai gambar termuat
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  // n partikel di sekitar (x, y, z); spread = sebaran posisi awal (blok)
  spawn(x, y, z, count = 1, spread = 0) {
    const o = this.opt;
    for (let i = 0; i < count; i++) {
      const q = this.p[this.next];
      this.next = (this.next + 1) % this.p.length;
      q.alive = true;
      q.x = q.px = x + rnd() * spread;
      q.y = q.py = y + rnd() * spread * 0.5;
      q.z = q.pz = z + rnd() * spread;
      q.vx = rnd() * o.speed;
      q.vz = rnd() * o.speed;
      q.vy = o.up + Math.random() * o.speed * 0.5;
      q.life = o.life;
      q.age = 0;
    }
  }

  update(dtMs) {
    this.acc = Math.min(this.acc + dtMs, TICK_MS * 5);
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      for (let i = 0; i < this.p.length; i++) if (this.p[i].alive) this.tick(this.p[i]);
    }
  }

  tick(q) {
    q.px = q.x; q.py = q.y; q.pz = q.z;
    if (++q.age >= q.life) { q.alive = false; return; }
    q.x += q.vx; q.y += q.vy; q.z += q.vz;
    const d = this.opt.drag;
    q.vx *= d; q.vy *= d; q.vz *= d;
  }

  render(camera) {
    const m = camera.viewMatrix, d = this.data, t = this.acc / TICK_MS, s = this.opt.size;
    const rx = m[0], ry = m[4], rz = m[8], ux = m[1], uy = m[5], uz = m[9];   // sumbu kanan dan atas kamera di dunia
    let o = 0, n = 0;
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      if (!q.alive) continue;
      const x = q.px + (q.x - q.px) * t, y = q.py + (q.y - q.py) * t, z = q.pz + (q.z - q.pz) * t;
      for (let k = 0; k < 6; k++) {
        const e = CORNERS[ORDER[k]];
        d[o++] = x + (rx * e[0] + ux * e[1]) * s;
        d[o++] = y + (ry * e[0] + uy * e[1]) * s;
        d[o++] = z + (rz * e[0] + uz * e[1]) * s;
        d[o++] = e[2] ? 0.99 : 0.01; d[o++] = e[3] ? 0.99 : 0.01;
        d[o++] = 1; d[o++] = 1; d[o++] = 1;
      }
      n++;
    }
    if (n === 0) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.vp, false, camera.viewProjMatrix);
    gl.uniform1i(this.u.tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * PER_PARTICLE);
    gl.drawArrays(gl.TRIANGLES, 0, n * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      gl.deleteBuffer(this.vbo);
      gl.deleteVertexArray(this.vao);
      TextureLoader.dispose(gl, this.tex);
      ShaderProgram.dispose(gl, this.program);
    }
    this.gl = this.p = this.data = null;
  }
}
