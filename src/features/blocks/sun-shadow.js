import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { drawFacing } from "./chunk-cull.js";

// Shadow map matahari/bulan untuk pack shader yang memintanya (ShaderPack.wants("shadow"), mis. Miniature).
// Satu lintasan depth dari arah cahaya (ortografik, berpusat di kamera, ikut kamera per texel supaya tepi bayangan tidak bergetar)
// memakai mesh chunk yang sama dengan terrain. Hanya sisi yang menghadap cahaya digambar (drawFacing dengan "kamera" semu jauh di arah cahaya).
// Distorsi seperti Miniature (getShadowDistortion): xy /= 0.8|xy| + 0.2 -> texel lebih rapat di dekat pemain.
// Digambar ulang hanya bila: pusat bergeser satu texel, matahari bergeser > 0.1 derajat, mesh chunk berubah, atau pengaturan berganti.
const VS = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 1) in vec2 a_uv;
uniform mat4 u_vp;
out vec2 v_uv;
void main() {
  vec4 c = u_vp * vec4(a_position, 1.0);
  c.xy /= 0.8 * abs(c.xy) + 0.2;
  v_uv = a_uv;
  gl_Position = c;
}`;
const FS = `#version 300 es
precision mediump float;
uniform sampler2D u_texture;
in vec2 v_uv;
out vec4 o;
void main() {
  if (texture(u_texture, v_uv).a < 0.1) discard;   // daun/tanaman berlubang tidak membuat bayangan penuh
  o = vec4(0.0);
}`;

const FAR_PAD = 96;   // jarak mata cahaya di atas jarak bayangan: menampung tinggi dunia

export class SunShadow {
  constructor(gl, res, terrain) {
    this.gl = gl; this.res = res; this.terrain = terrain;
    this.program = ShaderProgram.create(gl, VS, FS);
    this.uVp = gl.getUniformLocation(this.program, "u_vp");
    this.uTex = gl.getUniformLocation(this.program, "u_texture");
    this.fbo = gl.createFramebuffer();
    this.tex = gl.createTexture();
    this.size = 0;
    this.vp = new Float32Array(16);
    this.out = { tex: this.tex, vp: this.vp, range: 1, dist: 96 };   // dibaca pack lewat BlockResources.shadow
    this.key = "";
    this.version = -1;
    this.elev = 999;
    this.cx = 1e9; this.cy = 1e9; this.cz = 1e9;
    this.fake = new Float32Array(3);
  }

  allocate(size) {
    const gl = this.gl;
    this.size = size;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok;
  }

  // Dipanggil tiap frame sebelum terrain.render. Mengembalikan data shadow untuk pack, atau null (shadow mati / siang-malam bergantian).
  // s = { size, dist } ; sun = vektor arah matahari (dunia, satuan) ; light = arah cahaya (matahari siang / berlawanan di malam)
  update(camera, time, s, sunY) {
    const gl = this.gl;
    if (!time || Math.abs(100 * sunY) < 5) return null;   // diffuse = 0 di sekitar fajar/senja: tidak ada bayangan yang perlu digambar
    const el = time.sunElevation * Math.PI / 180, day = sunY > 0;
    const lx = (day ? 1 : -1) * Math.cos(el), ly = (day ? 1 : -1) * Math.sin(el);   // arah KE cahaya (z = 0)
    const size = s.size, dist = s.dist, half = dist, R = dist + FAR_PAD, far = 2 * R;
    if (size !== this.size && !this.allocate(size)) return null;

    // Basis cahaya (L.z = 0): maju f = -L, kanan r = (fy, -fx, 0), atas u = (0, 0, 1)
    const fx = -lx, fy = -ly, rx = fy, ry = -fx;
    const cam = camera.position;
    // pusat dibulatkan ke texel pada bidang cahaya (anti bergetar)
    const texel = (2 * half) / size;
    const cr = cam[0] * rx + cam[1] * ry, cu = cam[2];
    const sr = Math.round(cr / texel) * texel, su = Math.round(cu / texel) * texel;
    const px = cam[0] + (sr - cr) * rx, py = cam[1] + (sr - cr) * ry, pz = su;
    const ex = px + lx * R, ey = py + ly * R, ez = pz;   // mata cahaya

    const key = size + ":" + dist;
    const moved = Math.abs(sr - this.cx) > 1e-6 || Math.abs(su - this.cy) > 1e-6 || Math.abs(cam[1] - this.cz) > 6;
    if (key === this.key && !moved && Math.abs(time.sunElevation - this.elev) < 0.1 && this.terrain.version === this.version) return this.out;
    this.key = key; this.cx = sr; this.cy = su; this.cz = cam[1]; this.elev = time.sunElevation; this.version = this.terrain.version;

    // vp = ortho * view (kolom-utama). x' = r.(p-eye)/half ; y' = (pz-ez)/half ; z' = 2 (f.(p-eye))/far - 1  (z01 = jarak/far)
    const v = this.vp, sx = 1 / half, k = 2 / far;
    v.fill(0);
    v[0] = rx * sx; v[4] = ry * sx; v[12] = -(rx * ex + ry * ey) * sx;
    v[9] = sx;      v[13] = -ez * sx;
    v[2] = fx * k;  v[6] = fy * k;  v[14] = -(fx * ex + fy * ey) * k - 1;
    v[15] = 1;

    this.out.range = far; this.out.dist = dist;
    this.render(lx, ly, cam, dist);
    return this.out;
  }

  render(lx, ly, cam, dist) {
    const gl = this.gl, fb = gl.getParameter(gl.FRAMEBUFFER_BINDING), vp = gl.getParameter(gl.VIEWPORT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.size, this.size);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uVp, false, this.vp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.res.texture);
    gl.uniform1i(this.uTex, 0);
    const fake = this.fake;
    fake[0] = cam[0] + lx * 1e6; fake[1] = cam[1] + ly * 1e6; fake[2] = cam[2];   // sisi yang menghadap cahaya
    const lim = dist + 16;
    for (const e of this.terrain.entries.values()) {
      const m = e.mesh;
      if (!m) continue;
      const b = m.box;
      const dx = Math.max(b[0] - cam[0], 0, cam[0] - b[3]), dz = Math.max(b[2] - cam[2], 0, cam[2] - b[5]);
      if (dx > lim || dz > lim) continue;
      drawFacing(gl, m, fake);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    ShaderProgram.dispose(gl, this.program);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteTexture(this.tex);
    this.gl = null;
  }
}
