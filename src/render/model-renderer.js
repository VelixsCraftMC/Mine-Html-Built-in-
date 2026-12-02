import { TextureLoader } from "../shaders/RenderVulkan/texture-loader.js";
import { BlockLight } from "../features/blocks/block-light.js";
import { boxVisible } from "../features/blocks/chunk-cull.js";
import { ViewChunks, DetailChunks, WorldConfig as W } from "../features/blocks/config.js";
import { rotX, rotZ } from "../features/chest/chest-config.js";
import { faceHidden } from "../features/blocks/face-hide.js";
import { vertexShade } from "../features/blocks/vertex-ao.js";

const QUAD = [0, 1, 2, 0, 2, 3];
const SIZES = [3, 2, 3, 1];   // posisi, uv, normal, cahaya (lokasi atribut 0..3, sama dengan blok)

// Menggambar semua blok bentuk "model" di dunia: satu mesh dinamis per frame per jenis blok (jumlahnya kecil), memakai shader blok
// + atlas model sendiri. Cahaya = tertinggi di sel-sel sekitar. Arah hadap memutar model kelipatan 90 derajat di sumbu Y.
export class ModelBlockRenderer {
  constructor(gl, res, store, light) {
    this.gl = gl; this.res = res; this.store = store; this.light = light;
    this.tex = new Map();   // numId -> tekstur atlas model
    store.ids.forEach((def, id) => this.tex.set(id, TextureLoader.fromCanvas(gl, def.modelData.canvas, null, false)));
    this.cap = 0;
    this.data = SIZES.map(() => new Float32Array(0));
    this.n = 0;
    this.sc = [-1, -1, -1, -1];   // shade AO 4 sudut sisi yang sedang dibangun (satu perhitungan per sudut, bukan per simpul segitiga)
    this.vao = gl.createVertexArray();
    this.vbos = SIZES.map(() => gl.createBuffer());
    gl.bindVertexArray(this.vao);
    SIZES.forEach((size, loc) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbos[loc]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  grow(extra) {
    if (this.n + extra <= this.cap) return;
    this.cap = Math.max(this.cap * 2, this.n + extra, 1024);
    this.data = this.data.map((old, i) => { const a = new Float32Array(this.cap * SIZES[i]); a.set(old); return a; });
  }

  shadeAt(c) {
    const L = this.light;
    let lv = L.level(c.x, c.y + 1, c.z);
    lv = Math.max(lv, L.level(c.x + 1, c.y, c.z), L.level(c.x - 1, c.y, c.z), L.level(c.x, c.y, c.z + 1), L.level(c.x, c.y, c.z - 1));
    return BlockLight.brightness(lv);
  }

  // ao = ambient occlusion dari blok penuh di sekitar (per simpul, ala Minecraft); false = cahaya rata satu nilai per blok
  emit(c, faces, ao = true) {
    this.grow(faces.length * 6);
    const [P, U, N, S] = this.data, k = c.facing, shade = this.shadeAt(c), grid = this.store.grid, sc = this.sc;
    let n = this.n;
    for (let f = 0; f < faces.length; f++) {
      const face = faces[f];
      if (faceHidden(this.store.grid, c.x, c.y, c.z, face.verts, k, rotX, rotZ)) continue;   // sisi menempel blok penuh: tidak terlihat
      const wnx = rotX(k, face.n[0], face.n[2]), wnz = rotZ(k, face.n[0], face.n[2]);
      sc[0] = sc[1] = sc[2] = sc[3] = -1;
      for (let q = 0; q < 6; q++) {
        const i = QUAD[q], v = face.verts[i], uv = face.uv[i], rx = v[0] - 8, rz = v[2] - 8;
        P[n * 3] = c.x + (8 + rotX(k, rx, rz)) / 16;
        P[n * 3 + 1] = c.y + v[1] / 16;
        P[n * 3 + 2] = c.z + (8 + rotZ(k, rx, rz)) / 16;
        U[n * 2] = uv[0]; U[n * 2 + 1] = uv[1];
        N[n * 3] = wnx; N[n * 3 + 1] = face.n[1]; N[n * 3 + 2] = wnz;
        if (!ao) S[n] = shade;
        else {
          if (sc[i] < 0) sc[i] = vertexShade(grid, this.light, c.x, c.y, c.z, P[n * 3] - c.x, P[n * 3 + 1] - c.y, P[n * 3 + 2] - c.z, wnx, face.n[1], wnz, shade);
          S[n] = sc[i];
        }
        n++;
      }
    }
    this.n = n;
  }

  render(camera) {
    const store = this.store;
    if (store.map.size === 0) return;
    const gl = this.gl, cam = camera.position, pcx = Math.floor(cam[0] / W.chunk), pcz = Math.floor(cam[2] / W.chunk);
    const MAX_DIST = (ViewChunks + 1) * W.chunk;
    let used = false;
    for (const [id, set] of store.byDef) {
      if (set.size === 0) continue;
      const def = store.ids.get(id), faces = def.modelData.faces, ao = W.smoothLighting && def.ao !== false;   // def.ao: properties.ambient_occlusion / ambientocclusion model / jenis render
      this.n = 0;
      for (const c of set) {
        const dx = c.x + 0.5 - cam[0], dz = c.z + 0.5 - cam[2];
        if (dx * dx + dz * dz > MAX_DIST * MAX_DIST) continue;
        if (Math.max(Math.abs((c.x >> 4) - pcx), Math.abs((c.z >> 4) - pcz)) >= DetailChunks) continue;   // mendekati tepi simulasi: disembunyikan
        if (!boxVisible([c.x - 1, c.y - 1, c.z - 1, c.x + 2, c.y + 2, c.z + 2])) continue;
        this.emit(c, faces, ao);
      }
      if (this.n === 0) continue;
      if (!used) { this.res.use(camera); gl.disable(gl.BLEND); used = true; }
      gl.bindTexture(gl.TEXTURE_2D, this.tex.get(id));
      gl.bindVertexArray(this.vao);
      SIZES.forEach((size, loc) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbos[loc]);
        gl.bufferData(gl.ARRAY_BUFFER, this.data[loc].subarray(0, this.n * size), gl.DYNAMIC_DRAW);
      });
      gl.drawArrays(gl.TRIANGLES, 0, this.n);
    }
    if (used) { gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindTexture(gl.TEXTURE_2D, this.res.texture); }
  }

  dispose() {
    const gl = this.gl;
    this.tex.forEach(t => TextureLoader.dispose(gl, t));
    this.vbos.forEach(b => gl.deleteBuffer(b));
    gl.deleteVertexArray(this.vao);
    this.tex.clear();
    this.data = null;
    this.gl = this.res = this.store = this.light = null;
  }
}
