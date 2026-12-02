import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { BlockLight } from "../blocks/block-light.js";
import { vertexShade } from "../blocks/vertex-ao.js";
import { boxVisible } from "../blocks/chunk-cull.js";
import { ViewChunks, WorldConfig as W } from "../blocks/config.js";
import { faceHidden } from "../blocks/face-hide.js";
import { rotX, rotZ } from "./stair-config.js";
import { parseStairGeo, maskOf, coveredInside, onBoundary } from "./stair-geo.js";

const TEX = 16;
const QUAD = [0, 1, 2, 0, 2, 3];
const SIZES = [3, 2, 3, 1];   // posisi, uv, normal, cahaya (lokasi atribut 0..3, sama dengan blok)

// Menggambar semua tangga dunia sebagai satu mesh dinamis per frame, dengan shader blok + tekstur tangga sendiri. Bentuk dari stairs.geo.json:
// 8 kubus seperempat; yang dipakai = lempeng penuh + seperempat anak tangga menurut bentuk (lurus / sudut). Tangga bisa banyak (bangunan),
// jadi digambar di seluruh jarak render (bukan hanya DetailChunks seperti pintu) dan mesh tiap tangga disimpan (c.cache) dan baru dibangun ulang bila c.dirty (blok di sekitarnya berubah) atau mode AO berganti.
export class StairRenderer {
  constructor(gl, res, store, light, entityData) {
    this.gl = gl; this.res = res; this.store = store; this.light = light;
    this.geo = parseStairGeo(entityData.models.geo, TEX);
    const img = document.createElement("canvas");
    img.width = img.height = TEX;
    const g = img.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(entityData.images.main, 0, 0, TEX, TEX);
    this.texture = TextureLoader.fromCanvas(gl, img, null, false);
    this.sc = [-1, -1, -1, -1];   // shade AO 4 sudut sisi yang sedang dibangun
    this.cap = 0;
    this.data = SIZES.map(() => new Float32Array(0));
    this.n = 0;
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
    this.cap = Math.max(this.cap * 2, this.n + extra, 4096);
    this.data = this.data.map((old, i) => { const a = new Float32Array(this.cap * SIZES[i]); a.set(old); return a; });
  }

  shadeAt(c) {
    const L = this.light;
    let lv = Math.max(L.level(c.x, c.y + 1, c.z), L.level(c.x, c.y - 1, c.z), L.level(c.x, c.y, c.z));
    lv = Math.max(lv, L.level(c.x + 1, c.y, c.z), L.level(c.x - 1, c.y, c.z), L.level(c.x, c.y, c.z + 1), L.level(c.x, c.y, c.z - 1));
    return BlockLight.brightness(lv);
  }

  // Menambah semua sisi tangga ke buffer (sisi di dalam sel antar seperempat dan sisi menempel blok penuh dibuang)
  emit(c, ao) {
    this.grow(7 * 6 * 6);   // paling banyak 7 kubus x 6 sisi x 6 titik (sudut dalam)
    const d = this.store.data(c), mask = maskOf(this.geo, c.half, d.quarters), grid = this.store.grid, sc = this.sc, shade = this.shadeAt(c), [P, U, N, S] = this.data;
    let n = this.n;
    for (const bone of Object.values(this.geo)) {
      if (!(mask >> bone.bit & 1)) continue;
      for (const face of bone.faces) {
        if (coveredInside(mask, bone.bit, face.n) || (onBoundary(bone.bit, face.n) && faceHidden(grid, c.x, c.y, c.z, face.verts, 0, rotX, rotZ))) continue;
        sc[0] = sc[1] = sc[2] = sc[3] = -1;
        for (let q = 0; q < 6; q++) {
          const i = QUAD[q], v = face.verts[i], uv = face.uv[i];
          P[n * 3] = c.x + v[0] / 16; P[n * 3 + 1] = c.y + v[1] / 16; P[n * 3 + 2] = c.z + v[2] / 16;
          U[n * 2] = uv[0]; U[n * 2 + 1] = uv[1];
          N[n * 3] = face.n[0]; N[n * 3 + 1] = face.n[1]; N[n * 3 + 2] = face.n[2];
          if (!ao) S[n] = shade;
          else {
            if (sc[i] < 0) sc[i] = vertexShade(grid, this.light, c.x, c.y, c.z, P[n * 3] - c.x, P[n * 3 + 1] - c.y, P[n * 3 + 2] - c.z, face.n[0], face.n[1], face.n[2], shade);
            S[n] = sc[i];
          }
          n++;
        }
      }
    }
    this.n = n;
  }

  // Menambahkan mesh satu tangga: dari cache bila masih sah, kalau tidak dibangun ulang lalu disimpan
  put(c, ao) {
    const k = c.cache;
    if (k && !c.dirty && c.ao === ao) {
      this.grow(k.n);
      k.a.forEach((a, i) => this.data[i].set(a, this.n * SIZES[i]));
      this.n += k.n;
      return;
    }
    const s = this.n;
    this.emit(c, ao);
    c.cache = { n: this.n - s, a: this.data.map((d, i) => d.slice(s * SIZES[i], this.n * SIZES[i])) };
    c.dirty = false; c.ao = ao;
  }

  render(camera) {
    const store = this.store;
    if (store.map.size === 0) return;
    const cam = camera.position, ao = W.smoothLighting;
    const MAX_DIST = (ViewChunks + 1) * W.chunk;   // ViewChunks bisa berubah (Video Settings)
    this.n = 0;
    for (const c of store.map.values()) {
      const dx = c.x + 0.5 - cam[0], dz = c.z + 0.5 - cam[2];
      if (dx * dx + dz * dz > MAX_DIST * MAX_DIST) continue;
      if (!boxVisible([c.x, c.y, c.z, c.x + 1, c.y + 1, c.z + 1])) continue;
      this.put(c, ao);
    }
    if (this.n === 0) return;
    const gl = this.gl;
    this.res.use(camera);                         // program blok + uniform kamera/kabut/cahaya
    gl.bindTexture(gl.TEXTURE_2D, this.texture);   // ganti atlas blok dengan tekstur tangga
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);   // urutan titik berlawanan arah jarum jam dari luar = depan
    gl.bindVertexArray(this.vao);
    SIZES.forEach((size, loc) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbos[loc]);
      gl.bufferData(gl.ARRAY_BUFFER, this.data[loc].subarray(0, this.n * size), gl.DYNAMIC_DRAW);
    });
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.res.texture);   // renderer berikutnya / item memakai atlas blok lagi
  }

  dispose() {
    const gl = this.gl;
    TextureLoader.dispose(gl, this.texture);
    this.vbos.forEach(b => gl.deleteBuffer(b));
    gl.deleteVertexArray(this.vao);
    this.texture = this.vao = this.vbos = this.data = null;
    this.gl = this.res = this.store = this.light = null;
  }
}
