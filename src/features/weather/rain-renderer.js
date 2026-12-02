import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { GameClock } from "../../core/clock/game-clock.js";
import { WeatherConfig as C } from "./config.js";

const TEXTURE = "assets/textures/environment/rain.png"; // 64 x 256: satu tekstur = 4 blok tinggi
const FLOATS = 9;                                         // posisi 3 + uv 2 + warna rgba 4
const PER_COLUMN = 12 * FLOATS;                           // maks 2 segmen x 6 titik per kolom

// Hash bilangan bulat -> 0..1 (stabil per kolom dunia, tanpa Math.random: garis tidak berkedip antar frame)
const hash = (x, z, k) => {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(k, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Hujan "Weather Effects Radius" Minecraft 26.x: hanya kotak (2r+1) x (2r+1) kolom di sekitar kamera (r = 3 -> 49 kolom), tinggi +-r dari mata.
// Satu garis (quad bertekstur rain.png) per kolom, dibangun ulang tiap frame ke satu buffer kecil dan digambar dengan SATU draw call,
// tanpa alokasi per frame. Kolom di bawah atap/blok tidak kebagian hujan (tinggi hujan = blok tertinggi + 1, seperti heightmap MOTION_BLOCKING).
// Ujung garis di udara memudar halus (alpha 0) supaya tidak tampak terpotong.
export class RainRenderer {
  constructor(gl, radius, env) {
    this.gl = gl;
    this.radius = radius;
    this.env = env;                         // { topAt(x, z) -> y blok padat tertinggi, brightness() -> 0..1 }
    this.program = ShaderPack.create(gl, "rain");
    this.u = { vp: gl.getUniformLocation(this.program, "u_viewProj"), tex: gl.getUniformLocation(this.program, "u_texture") };
    const cols = (2 * radius + 1) ** 2;
    this.data = new Float32Array(cols * PER_COLUMN);
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.texture = TextureLoader.createDefault(gl, [0, 0, 0, 0]); // placeholder transparan sampai rain.png selesai dimuat
    this.disposed = false;
    this.loadTexture();
  }

  // Tekstur dengan wrap REPEAT (garis menggulir terus ke bawah); TextureLoader.upload memakai CLAMP, jadi dimuat di sini
  loadTexture() {
    const img = new Image();
    img.onload = () => {
      img.onload = img.onerror = null;
      const gl = this.gl;
      if (this.disposed || !gl) return;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.bindTexture(gl.TEXTURE_2D, null);
    };
    img.onerror = () => { img.onload = img.onerror = null; console.warn("[Rain] rain.png gagal dimuat:", TEXTURE); };
    img.src = TEXTURE;
  }

  // Satu titik (posisi, uv, warna rgb = c, alpha); tanpa array sementara agar tidak ada sampah memori tiap frame
  static vert(d, o, x, y, z, u, v, c, a) {
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = u; d[o + 4] = v;
    d[o + 5] = c; d[o + 6] = c; d[o + 7] = c; d[o + 8] = a;
    return o + FLOATS;
  }

  // Satu segmen tegak (2 segitiga) dari y0 ke y1; a0/a1 = alpha ujung bawah/atas
  static quad(d, o, x0, z0, x1, z1, y0, y1, u0, u1, v0, v1, c, a0, a1) {
    o = RainRenderer.vert(d, o, x0, y0, z0, u0, v0, c, a0);
    o = RainRenderer.vert(d, o, x1, y0, z1, u1, v0, c, a0);
    o = RainRenderer.vert(d, o, x1, y1, z1, u1, v1, c, a1);
    o = RainRenderer.vert(d, o, x0, y0, z0, u0, v0, c, a0);
    o = RainRenderer.vert(d, o, x1, y1, z1, u1, v1, c, a1);
    return RainRenderer.vert(d, o, x0, y1, z0, u0, v1, c, a1);
  }

  render(camera, level) {
    const gl = this.gl, R = this.radius;
    if (!gl || !this.program || level <= 0.004 || R <= 0) return;
    const cam = camera.position, vm = camera.viewMatrix, S = C.strip;
    const cx = Math.floor(cam[0]), cz = Math.floor(cam[2]), camY = cam[1], fy = Math.floor(camY);
    const yMin = fy - R, yMax = fy + R;
    const rl = Math.hypot(vm[0], vm[8]) || 1, hx = vm[0] / rl * 0.5, hz = vm[8] / rl * 0.5; // setengah lebar garis, searah sumbu kanan kamera (mendatar)
    const ticks = GameClock.now / C.tickMs, bright = this.env.brightness(), r2 = R * R, d = this.data;
    let o = 0;
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = cx + dx, z = cz + dz, ground = this.env.topAt(x, z) + 1;   // tinggi hujan = permukaan tertinggi
        if (ground > yMax) continue;                                          // di bawah atap
        const px = x + 0.5, pz = z + 0.5, ex = px - cam[0], ez = pz - cam[2];
        const a = Math.min(1, ((1 - (ex * ex + ez * ez) / r2) * 0.5 + 0.5) * level); // makin jauh dari kamera makin tipis (rumus Java)
        if (a <= 0.01) continue;
        const u0 = hash(x, z, 1), speed = (S.speedMin + hash(x, z, 2) * (S.speedMax - S.speedMin)) / S.speedDiv;
        const scroll = ((ticks + hash(x, z, 3) * 32) * speed) % 1;           // jatuh ke bawah; tiap kolom beda fase dan kecepatan
        const yb = Math.max(ground, yMin), ym = Math.min(Math.max(camY, yb), yMax);
        const vOf = y => y * S.vPerBlock + scroll;
        if (ym - yb > 0.001) o = RainRenderer.quad(d, o, px - hx, pz - hz, px + hx, pz + hz, yb, ym, u0, u0 + 1, vOf(yb), vOf(ym), bright, yb === ground ? a : 0, a);
        if (yMax - ym > 0.001) o = RainRenderer.quad(d, o, px - hx, pz - hz, px + hx, pz + hz, ym, yMax, u0, u0 + 1, vOf(ym), vOf(yMax), bright, a, 0);
      }
    }
    if (o === 0) return;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.vp, false, camera.viewProjMatrix);
    gl.uniform1i(this.u.tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, o);
    gl.drawArrays(gl.TRIANGLES, 0, o / FLOATS);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  dispose() {
    this.disposed = true;
    const gl = this.gl;
    if (gl) {
      gl.deleteBuffer(this.vbo);
      gl.deleteVertexArray(this.vao);
      TextureLoader.dispose(gl, this.texture);
      ShaderProgram.dispose(gl, this.program);
    }
    this.gl = this.env = this.data = this.program = null;
  }
}
