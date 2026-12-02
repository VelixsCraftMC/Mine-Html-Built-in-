import { ShaderPack } from "../../shaders/shader-pack.js";
import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { DeathConfig as C } from "./config.js";

const TICK_MS = 50;
const FLOATS = 8;                  // posisi 3 + uv 2 + warna 3
const PER_PARTICLE = 6 * FLOATS;
const GRAVITY = -0.1;              // negatif = naik pelan (ExplodeParticle)
const FRICTION = 0.9;
const FRAME = 8;                   // tiap frame sprite 8 x 8 piksel
const CORNERS = [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]];
const ORDER = [0, 1, 2, 0, 2, 3];
const DEFAULT_FRAMES = ["generic_7", "generic_6", "generic_5", "generic_4", "generic_3", "generic_2", "generic_1", "generic_0"];

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const rnd = () => Math.random() * 2 - 1;

// Asap "poof" saat badan pemain hilang (ExplodeParticle Java): 20 partikel abu-abu, animasi 8 frame
// (assets/particles/poof.json, urutan frame = urutan daftar), naik pelan, tanpa blend (alpha-test).
// env = { isSolid(x, y, z), light(x, y, z) -> 0..1 }, dioper layer "poof".
export class PoofParticles {
  constructor(gl, env) {
    this.gl = gl;
    this.env = env;
    this.max = C.poof.max;
    this.p = Array.from({ length: this.max }, () => ({
      alive: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 0.1, tint: 1, ground: false
    }));
    this.next = 0;
    this.acc = 0;
    this.frames = DEFAULT_FRAMES.length;
    this.data = new Float32Array(this.max * PER_PARTICLE);
    this.program = ShaderPack.create(gl, "particle");
    this.u = {
      vp: gl.getUniformLocation(this.program, "u_viewProj"),
      tex: gl.getUniformLocation(this.program, "u_texture")
    };
    this.tex = TextureLoader.createDefault(gl, [0, 0, 0, 0]);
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
    this.disposed = false;
    this.loadSprites();
  }

  async loadSprites() {
    let names = DEFAULT_FRAMES;
    try {
      const res = await fetch("assets/particles/poof.json");
      if (res.ok) {
        const list = (await res.json()).textures;
        if (Array.isArray(list) && list.length) names = list.map(s => String(s).replace(/^[^:]*:/, ""));
      }
    } catch (err) {
      console.warn("[Poof] poof.json gagal dimuat, memakai urutan bawaan:", err);
    }
    const imgs = await Promise.all(names.map(n => new Promise(ok => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ok(null);
      im.src = `assets/textures/particle/${n}.png`;
    })));
    if (this.disposed || imgs.some(im => !im)) {
      if (!this.disposed) console.warn("[Poof] tekstur partikel gagal dimuat");
      return;
    }
    const cv = document.createElement("canvas");
    cv.width = FRAME * imgs.length; cv.height = FRAME;
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    for (let i = 0; i < imgs.length; i++) g.drawImage(imgs[i], i * FRAME, 0, FRAME, FRAME);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.frames = imgs.length;
  }

  // Letupan asap di sekitar (x, y, z) = kaki pemain (LivingEntity.makePoofParticles)
  burst(x, y, z) {
    const k = C.poof;
    for (let i = 0; i < k.count; i++) {
      const q = this.p[this.next];
      this.next = (this.next + 1) % this.max;
      q.alive = true;
      q.x = q.px = x + rnd() * k.spreadXZ;
      q.y = q.py = y + Math.random() * k.spreadY;
      q.z = q.pz = z + rnd() * k.spreadXZ;
      q.vx = gauss() * k.speed + rnd() * 0.05;   // blok per tick
      q.vy = gauss() * k.speed + rnd() * 0.05;
      q.vz = gauss() * k.speed + rnd() * 0.05;
      q.tint = Math.random() * 0.3 + 0.7;
      q.size = 0.1 * (Math.random() * Math.random() * 6 + 1);
      q.life = Math.floor(16 / (Math.random() * 0.8 + 0.2)) + 2;
      q.age = 0;
      q.ground = false;
    }
  }

  update(dtMs) {
    this.acc = Math.min(this.acc + dtMs, TICK_MS * 5);
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      for (let i = 0; i < this.max; i++) if (this.p[i].alive) this.tick(this.p[i]);
    }
  }

  tick(q) {
    q.px = q.x; q.py = q.y; q.pz = q.z;
    if (q.age++ >= q.life) { q.alive = false; return; }
    q.vy -= 0.04 * GRAVITY;
    const s = this.env.isSolid, nx = q.x + q.vx, ny = q.y + q.vy, nz = q.z + q.vz;
    if (s(Math.floor(nx), Math.floor(q.y), Math.floor(q.z))) q.vx = 0; else q.x = nx;
    if (s(Math.floor(q.x), Math.floor(q.y), Math.floor(nz))) q.vz = 0; else q.z = nz;
    q.ground = false;
    if (s(Math.floor(q.x), Math.floor(ny), Math.floor(q.z))) { q.ground = q.vy < 0; q.vy = 0; } else q.y = ny;
    q.vx *= FRICTION; q.vy *= FRICTION; q.vz *= FRICTION;
    if (q.ground) { q.vx *= 0.7; q.vz *= 0.7; }
  }

  render(camera) {
    const m = camera.viewMatrix, d = this.data, t = this.acc / TICK_MS, last = this.frames - 1;
    const rx = m[0], ry = m[4], rz = m[8], ux = m[1], uy = m[5], uz = m[9]; // sumbu kanan dan atas kamera di dunia
    let o = 0, n = 0;
    for (let i = 0; i < this.max; i++) {
      const q = this.p[i];
      if (!q.alive) continue;
      const x = q.px + (q.x - q.px) * t, y = q.py + (q.y - q.py) * t, z = q.pz + (q.z - q.pz) * t;
      const sh = this.env.light(Math.floor(x), Math.floor(y), Math.floor(z)) * q.tint;
      const f = Math.min(last, Math.floor(q.age * last / q.life)); // SpriteSet.get(age, lifetime)
      const u0 = (f + 0.01) / this.frames, u1 = (f + 0.99) / this.frames, s = q.size;
      for (let k = 0; k < 6; k++) {
        const e = CORNERS[ORDER[k]];
        d[o++] = x + (rx * e[0] + ux * e[1]) * s;
        d[o++] = y + (ry * e[0] + uy * e[1]) * s;
        d[o++] = z + (rz * e[0] + uz * e[1]) * s;
        d[o++] = e[2] ? u1 : u0; d[o++] = e[3];
        d[o++] = sh; d[o++] = sh; d[o++] = sh;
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
    this.disposed = true;
    const gl = this.gl;
    if (gl) {
      gl.deleteBuffer(this.vbo);
      gl.deleteVertexArray(this.vao);
      TextureLoader.dispose(gl, this.tex);
      ShaderProgram.dispose(gl, this.program);
    }
    this.gl = this.env = this.p = this.data = null;
  }
}
