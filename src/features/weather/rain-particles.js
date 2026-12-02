import { ShaderPack } from "../../shaders/shader-pack.js";
import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { WeatherConfig as C } from "./config.js";

const FLOATS = 8;                  // posisi 3 + uv 2 + warna 3
const PER_PARTICLE = 6 * FLOATS;
const FRAME = 8;                   // tiap frame sprite 8 x 8 piksel
const MIN_Y = -4;                  // dasar dunia: hujan tidak jatuh di bawahnya (WorldConfig.minY)
const CORNERS = [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]];
const ORDER = [0, 1, 2, 0, 2, 3];
const DEFAULT_FRAMES = ["splash_0", "splash_1", "splash_2", "splash_3"];

// Percikan hujan di tanah (WaterDropParticle Java, sprite splash_0..3 dari assets/particles/rain.json): muncul di permukaan kolom acak
// dalam radius cuaca, memercik ke atas, jatuh dengan gravitasi, dan hilang saat menyentuh tanah (50%) atau umurnya habis.
// Kolam partikel tetap (tanpa alokasi), satu buffer dinamis, satu draw call, alpha-test tanpa blend (shader "particle").
// env = { topAt(x, z), isSolid(x, y, z), light(x, y, z) -> 0..1 }
export class RainParticles {
  constructor(gl, env) {
    this.gl = gl;
    this.env = env;
    this.max = C.splash.max;
    this.p = Array.from({ length: this.max }, () => ({ alive: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0.1, frame: 0 }));
    this.next = 0;
    this.acc = 0;
    this.frames = DEFAULT_FRAMES.length;
    this.data = new Float32Array(this.max * PER_PARTICLE);
    this.program = ShaderPack.create(gl, "particle");
    this.u = { vp: gl.getUniformLocation(this.program, "u_viewProj"), tex: gl.getUniformLocation(this.program, "u_texture") };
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

  // Urutan sprite dari rain.json (gagal = urutan bawaan); semua frame digabung ke satu strip tekstur
  async loadSprites() {
    let names = DEFAULT_FRAMES;
    try {
      const res = await fetch("assets/particles/rain.json");
      if (res.ok) {
        const list = (await res.json()).textures;
        if (Array.isArray(list) && list.length) names = list.map(s => String(s).replace(/^[^:]*:/, ""));
      }
    } catch (err) {
      console.warn("[Rain] rain.json gagal dimuat, memakai urutan bawaan:", err);
    }
    const imgs = await Promise.all(names.map(n => new Promise(ok => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ok(null);
      im.src = `assets/textures/particle/${n}.png`;
    })));
    if (this.disposed || imgs.some(im => !im)) {
      if (!this.disposed) console.warn("[Rain] tekstur percikan gagal dimuat");
      return;
    }
    const cv = document.createElement("canvas");
    cv.width = FRAME * imgs.length; cv.height = FRAME;
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    for (let i = 0; i < imgs.length; i++) g.drawImage(imgs[i], i * FRAME, 0, FRAME, FRAME);
    const gl = this.gl;
    TextureLoader.upload(gl, this.tex, cv);
    this.frames = imgs.length;
  }

  // Maju dalam tick 50 ms (maks 5 tick susulan). cam = posisi kamera, level = tingkat hujan, R = radius cuaca
  update(dtMs, cam, level, R) {
    this.acc = Math.min(this.acc + dtMs, C.tickMs * 5);
    while (this.acc >= C.tickMs) {
      this.acc -= C.tickMs;
      for (let i = 0; i < this.max; i++) if (this.p[i].alive) this.tick(this.p[i]);
      if (level > 0 && R > 0) this.spawn(cam, level, R);
    }
  }

  // Jumlah per tick = 100 x hujan^2 pada radius 10 (Java), diskalakan ke luas radius sebenarnya
  spawn(cam, level, R) {
    const S = C.splash, want = level * level * S.perTickAtR10 * (R / 10) * (R / 10);
    const n = Math.floor(want) + (Math.random() < want - Math.floor(want) ? 1 : 0);
    const cx = Math.floor(cam[0]), cz = Math.floor(cam[2]);
    for (let i = 0; i < n; i++) {
      const x = cx + Math.floor(Math.random() * (2 * R + 1)) - R, z = cz + Math.floor(Math.random() * (2 * R + 1)) - R;
      const top = this.env.topAt(x, z), gy = top + 1;
      if (top < MIN_Y || gy > cam[1] + R || gy < cam[1] - R) continue;   // kolom kosong / di luar jangkauan tinggi
      this.add(x + Math.random(), gy, z + Math.random());
    }
  }

  add(x, y, z) {
    const q = this.p[this.next];
    this.next = (this.next + 1) % this.max;
    q.alive = true;
    q.x = q.px = x; q.y = q.py = y; q.z = q.pz = z;
    const ax = (Math.random() * 2 - 1) * 0.4, ay = (Math.random() * 2 - 1) * 0.4, az = (Math.random() * 2 - 1) * 0.4;
    const d1 = Math.hypot(ax, ay, az) || 1, d0 = (Math.random() + Math.random() + 1) * 0.15;
    q.vx = ax / d1 * d0 * 0.4 * 0.3;          // geseran samping kecil (xd, zd x 0,3)
    q.vz = az / d1 * d0 * 0.4 * 0.3;
    q.vy = Math.random() * 0.2 + 0.1;         // memercik ke atas
    q.life = Math.floor(8 / (Math.random() * 0.8 + 0.2));
    q.size = 0.1 * (Math.random() * 0.5 + 0.5) * 2;
    q.frame = Math.floor(Math.random() * this.frames);
  }

  tick(q) {
    q.px = q.x; q.py = q.y; q.pz = q.z;
    if (q.life-- <= 0) { q.alive = false; return; }
    q.vy -= C.splash.gravity;
    const s = this.env.isSolid, nx = q.x + q.vx, ny = q.y + q.vy, nz = q.z + q.vz;
    if (s(Math.floor(nx), Math.floor(q.y), Math.floor(q.z))) q.vx = 0; else q.x = nx;
    if (s(Math.floor(q.x), Math.floor(q.y), Math.floor(nz))) q.vz = 0; else q.z = nz;
    let ground = false;
    if (s(Math.floor(q.x), Math.floor(ny), Math.floor(q.z))) {
      if (q.vy < 0) { ground = true; q.y = Math.floor(ny) + 1; }   // mendarat di atas permukaan blok
      q.vy = 0;
    } else q.y = ny;
    const k = C.splash.drag;
    q.vx *= k; q.vy *= k; q.vz *= k;
    if (ground) {
      if (Math.random() < 0.5) { q.alive = false; return; }
      q.vx *= C.splash.groundDrag; q.vz *= C.splash.groundDrag;
    }
  }

  render(camera) {
    const m = camera.viewMatrix, d = this.data, t = this.acc / C.tickMs, F = this.frames;
    const rx = m[0], ry = m[4], rz = m[8], ux = m[1], uy = m[5], uz = m[9]; // sumbu kanan dan atas kamera di dunia
    let o = 0, n = 0;
    for (let i = 0; i < this.max; i++) {
      const q = this.p[i];
      if (!q.alive) continue;
      const x = q.px + (q.x - q.px) * t, y = q.py + (q.y - q.py) * t, z = q.pz + (q.z - q.pz) * t;
      const sh = this.env.light(Math.floor(x), Math.floor(y), Math.floor(z)), s = q.size;
      const u0 = (q.frame + 0.01) / F, u1 = (q.frame + 0.99) / F;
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
    this.gl = this.env = this.p = this.data = this.program = null;
  }
}
