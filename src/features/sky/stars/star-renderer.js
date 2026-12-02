import { ShaderProgram } from "../../../shaders/RenderVulkan/shader-program.js";
import { ShaderPack } from "../../../shaders/shader-pack.js";
import { SkyConfig } from "../config.js";

const DEG = Math.PI / 180;
const CORNERS = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]; // dua segitiga (sama dengan FullscreenQuad)
const FLOATS = 9;       // per titik: corner 2 + arah 3 + data bintang 4
const MIN_VISIBLE = 0.03;   // di bawah ini (f x f < 0,001) bintang tak terlihat

// PRNG kecil deterministik (mulberry32): seed sama = susunan bintang sama
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Data titik semua bintang: arah seragam di bola, ukuran, fase dan kecepatan kedip, kecerahan dasar.
export function buildStarData(cfg) {
  const rand = rng(cfg.seed), out = new Float32Array(cfg.count * 6 * FLOATS);
  const lerp = (a, b, t) => a + (b - a) * t;
  let o = 0;
  for (let i = 0; i < cfg.count; i++) {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z); // seragam di permukaan bola
    const dx = r * Math.cos(a), dy = r * Math.sin(a), dz = z;
    const size = lerp(cfg.sizeMin, cfg.sizeMax, rand());
    const phase = rand() * Math.PI * 2;
    const speed = lerp(cfg.twinkleSpeedMin, cfg.twinkleSpeedMax, rand());
    const bright = lerp(cfg.brightnessMin, cfg.brightnessMax, rand());
    for (let v = 0; v < 6; v++) {
      out[o++] = CORNERS[v * 2]; out[o++] = CORNERS[v * 2 + 1];
      out[o++] = dx; out[o++] = dy; out[o++] = dz;
      out[o++] = size; out[o++] = phase; out[o++] = speed; out[o++] = bright;
    }
  }
  return out;
}

// Bintang malam: berputar bersama matahari/bulan (sumbu Z), muncul saat senja, tiap bintang berkedip sendiri-sendiri.
export class StarRenderer {
  constructor(glContext) {
    const gl = this.gl = glContext.getGL();
    this.cfg = SkyConfig.stars;
    this.program = ShaderPack.create(gl, "stars");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), angle: loc("u_angle"), time: loc("u_time"),
      visible: loc("u_visible"), distance: loc("u_distance"), height: loc("u_height"), minPx: loc("u_minPx"),
      twinkle: loc("u_twinkle") };
    const data = buildStarData(this.cfg);
    this.count = data.length / FLOATS;
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = FLOATS * 4;
    [[0, 2, 0], [1, 3, 2], [2, 4, 5]].forEach(([l, size, off]) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off * 4);
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.angle = 0;
    this.visible = 0;
    this.enabled = true;   // Video Settings > Stars
    this.blink = true;     // Video Settings > Stars Blink (false = tanpa kedip)
    this.seconds = 0;
  }

  // Waktu kedip hanya maju saat game berjalan (world.update dilewati saat jeda), jadi kedip ikut membeku
  update(dtMs, ctx) {
    this.seconds += dtMs * 0.001;
    this.angle = ctx.time.sunElevation * DEG;
    this.visible = ctx.time.starBrightness; // rumus Minecraft getStarBrightness (0..0,5): mulai terlihat di ujung senja, penuh saat malam
  }

  render(camera) {
    const gl = this.gl;
    if (!gl || !this.program || !this.enabled || this.visible < MIN_VISIBLE) return;
    const c = this.cfg, u = this.u;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(u.view, false, camera.viewMatrix);
    gl.uniform1f(u.angle, this.angle);
    gl.uniform1f(u.time, this.seconds);
    gl.uniform1f(u.visible, this.visible * this.visible);   // Minecraft: warna f x alpha f (f = starBrightness <= 0,5) -> puncak 0,25
    gl.uniform1f(u.distance, c.distance);
    gl.uniform1f(u.height, gl.drawingBufferHeight);
    gl.uniform1f(u.minPx, c.minPx);
    gl.uniform1f(u.twinkle, this.blink ? c.twinkle : 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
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
