import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { BlockTypes } from "../blocks/block-types.js";
import { BlockLight } from "../blocks/block-light.js";
import { boxVisible } from "../blocks/chunk-cull.js";
import { ViewChunks, DetailChunks, WorldConfig as W } from "../blocks/config.js";
import { parseBedModel, buildBedTemplate } from "./bed-model.js";
import { FOOT } from "./bed-config.js";

const TEX = 64;
const SIZES = [3, 2, 3, 1];   // posisi, uv, normal, cahaya (lokasi atribut 0..3, sama dengan blok)

// Menggambar semua bed dunia sebagai satu mesh dinamis per frame (jumlahnya kecil), memakai shader blok + atlas tekstur bed sendiri
// (satu slot per jenis bed / warna). Bed digambar renderer ini, bukan mesher chunk, jadi seperti chest: tidak membuat bayangan matahari
// dan tidak membuat ambient occlusion di sekitarnya, dan sendiri memakai cahaya rata per sel (tanpa AO sudut).
export class BedRenderer {
  constructor(gl, res, store, light) {
    this.gl = gl;
    this.res = res;
    this.store = store;
    this.light = light;
    const defs = BlockTypes.defs.filter(d => d && d.properties.entity === "bed" && d.entityData);
    this.slot = new Map();     // numId -> indeks slot atlas
    this.parts = [];           // slot -> { head: { faces }, foot: { faces } }
    this.tpl = new Map();      // `${slot}|${part}|${facing}` -> templat segitiga (dibuat sekali)
    const atlas = document.createElement("canvas");
    atlas.width = TEX * defs.length; atlas.height = TEX;
    const g = atlas.getContext("2d");
    g.imageSmoothingEnabled = false;
    defs.forEach((d, i) => {
      this.slot.set(d.numId, i);
      this.parts.push(parseBedModel(d.entityData.models.geo, i, defs.length, TEX, TEX));
      g.drawImage(d.entityData.images.main, i * TEX, 0, TEX, TEX);
    });
    this.texture = TextureLoader.fromCanvas(gl, atlas, null, false);
    this.cap = 0;
    this.data = SIZES.map(() => new Float32Array(0));
    this.n = 0;                                // jumlah titik terisi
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

  template(c) {
    const slot = this.slot.get(c.id);
    if (slot === undefined) return null;
    const k = slot + "|" + c.part + "|" + c.facing;
    let t = this.tpl.get(k);
    if (!t) { t = buildBedTemplate(this.parts[slot][c.part === FOOT ? "foot" : "head"].faces, c.facing); this.tpl.set(k, t); }
    return t;
  }

  // Cahaya sekitar bed: sel di atasnya dan empat sel samping (sel bed sendiri dianggap padat)
  shadeAt(c) {
    const L = this.light;
    let lv = L.level(c.x, c.y + 1, c.z);
    lv = Math.max(lv, L.level(c.x + 1, c.y, c.z), L.level(c.x - 1, c.y, c.z), L.level(c.x, c.y, c.z + 1), L.level(c.x, c.y, c.z - 1));
    return BlockLight.brightness(lv);
  }

  // Menambah satu bagian bed (satu sel) ke buffer: salin templat + geser ke sel
  emit(c) {
    const t = this.template(c);
    if (!t) return;
    this.grow(t.count);
    const [P, U, N, S] = this.data, n0 = this.n, shade = this.shadeAt(c), tp = t.P;
    for (let i = 0, m = t.count; i < m; i += 1) {
      const o = (n0 + i) * 3, s = i * 3;
      P[o] = c.x + tp[s]; P[o + 1] = c.y + tp[s + 1]; P[o + 2] = c.z + tp[s + 2];
      S[n0 + i] = shade;
    }
    U.set(t.U, n0 * 2);
    N.set(t.N, n0 * 3);
    this.n = n0 + t.count;
  }

  render(camera) {
    const store = this.store;
    if (store.map.size === 0) return;
    const cam = camera.position, pcx = Math.floor(cam[0] / W.chunk), pcz = Math.floor(cam[2] / W.chunk);
    this.n = 0;
    const MAX_DIST = (ViewChunks + 1) * W.chunk;   // ViewChunks bisa berubah (Video Settings)
    for (const c of store.map.values()) {
      const dx = c.x + 0.5 - cam[0], dz = c.z + 0.5 - cam[2];
      if (dx * dx + dz * dz > MAX_DIST * MAX_DIST) continue;
      if (Math.max(Math.abs((c.x >> 4) - pcx), Math.abs((c.z >> 4) - pcz)) >= DetailChunks) continue;   // mendekati tepi simulasi: bed (non-solid) disembunyikan
      if (!boxVisible([c.x, c.y, c.z, c.x + 1, c.y + 1, c.z + 1])) continue;
      this.emit(c);
    }
    if (this.n === 0) return;
    const gl = this.gl;
    this.res.use(camera);                        // program blok + uniform kamera/kabut/cahaya
    gl.bindTexture(gl.TEXTURE_2D, this.texture);  // ganti atlas blok dengan atlas bed
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    SIZES.forEach((size, loc) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbos[loc]);
      gl.bufferData(gl.ARRAY_BUFFER, this.data[loc].subarray(0, this.n * size), gl.DYNAMIC_DRAW);
    });
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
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
