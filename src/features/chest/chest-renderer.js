import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { BlockLight } from "../blocks/block-light.js";
import { vertexShade } from "../blocks/vertex-ao.js";
import { boxVisible } from "../blocks/chunk-cull.js";
import { ViewChunks, DetailChunks, WorldConfig as W } from "../blocks/config.js";
import { parseChestModel } from "./chest-model.js";
import { rotX, rotZ, LEFT, RIGHT, LID_MAX_ANGLE } from "./chest-config.js";
import { faceHidden } from "../blocks/face-hide.js";

const KINDS = ["normal", "left", "right"];   // urutan di atlas tekstur: normal.png | normal_double.png | normal_double.png (kiri dan kanan memakai satu berkas)
const TEX = 64;
const QUAD = [0, 1, 2, 0, 2, 3];
const SIZES = [3, 2, 3, 1];                   // posisi, uv, normal, cahaya (lokasi atribut 0..3, sama dengan blok)

// Menggambar semua chest dunia sebagai satu mesh dinamis per frame (jumlahnya kecil), memakai shader blok + atlas tekstur entitas sendiri.
// Tutup berputar di engsel sesuai chest.open. Cahaya = tingkat cahaya tertinggi di sel-sel sekitar (sel chest sendiri dihitung padat).
export class ChestRenderer {
  constructor(gl, res, store, light, entityData) {
    this.gl = gl;
    this.res = res;
    this.store = store;
    this.light = light;
    this.sc = [-1, -1, -1, -1];   // shade AO 4 sudut sisi yang sedang dibangun
    this.tpl = {};
    const atlas = document.createElement("canvas");
    atlas.width = TEX * KINDS.length; atlas.height = TEX;
    const g = atlas.getContext("2d");
    g.imageSmoothingEnabled = false;
    KINDS.forEach((k, i) => {
      this.tpl[k] = parseChestModel(entityData.models[k], i, KINDS.length, TEX, TEX);
      g.drawImage(entityData.images[k], i * TEX, 0, TEX, TEX);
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

  // Cahaya sekitar chest: sel di atasnya dan empat sel samping
  shadeAt(c) {
    const L = this.light;
    let lv = L.level(c.x, c.y + 1, c.z);
    lv = Math.max(lv, L.level(c.x + 1, c.y, c.z), L.level(c.x - 1, c.y, c.z), L.level(c.x, c.y, c.z + 1), L.level(c.x, c.y, c.z - 1));
    return BlockLight.brightness(lv);
  }

  // Menambah semua sisi satu chest ke buffer. angle = sudut buka tutup (rad).
  emit(c, angle) {
    const tpl = this.tpl[c.type === LEFT ? "left" : c.type === RIGHT ? "right" : "normal"], faces = tpl.faces;
    this.grow(faces.length * 6);
    const [P, U, N, S] = this.data, k = c.facing, ca = Math.cos(angle), sa = Math.sin(angle), pv = tpl.pivot;
    const shade = this.shadeAt(c), grid = this.store.grid, sc = this.sc, ao = W.smoothLighting;
    let n = this.n;
    for (let f = 0; f < faces.length; f++) {
      const face = faces[f], spin = face.lid && angle !== 0;
      if (!spin && faceHidden(this.store.grid, c.x, c.y, c.z, face.verts, k, rotX, rotZ)) continue;   // dasar chest di atas tanah dsb: tidak terlihat
      let nx = face.n[0], ny = face.n[1], nz = face.n[2];
      if (spin) { const y = ny * ca - nz * sa; nz = ny * sa + nz * ca; ny = y; }   // normal ikut berputar di sumbu X
      const wnx = rotX(k, nx, nz), wnz = rotZ(k, nx, nz);
      sc[0] = sc[1] = sc[2] = sc[3] = -1;
      for (let q = 0; q < 6; q++) {
        const i = QUAD[q], v = face.verts[i], uv = face.uv[i];
        let y = v[1], z = v[2];
        if (spin) { const dy = y - pv[1], dz = z - pv[2]; y = pv[1] + dy * ca - dz * sa; z = pv[2] + dy * sa + dz * ca; }
        const rx = v[0] - 8, rz = z - 8;
        P[n * 3] = c.x + (8 + rotX(k, rx, rz)) / 16;
        P[n * 3 + 1] = c.y + y / 16;
        P[n * 3 + 2] = c.z + (8 + rotZ(k, rx, rz)) / 16;
        U[n * 2] = uv[0]; U[n * 2 + 1] = uv[1];
        N[n * 3] = wnx; N[n * 3 + 1] = ny; N[n * 3 + 2] = wnz;
        if (!ao) S[n] = shade;
        else {   // AO dari blok penuh di sekitar; dihitung dari posisi tertutup (tutup yang terbuka tidak berkedip) dan normal tanpa putaran tutup
          if (sc[i] < 0) { const ax = v[0] - 8, az = v[2] - 8; sc[i] = vertexShade(grid, this.light, c.x, c.y, c.z, (8 + rotX(k, ax, az)) / 16, v[1] / 16, (8 + rotZ(k, ax, az)) / 16, wnx, face.n[1], wnz, shade); }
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
    const cam = camera.position, pcx = Math.floor(cam[0] / W.chunk), pcz = Math.floor(cam[2] / W.chunk);
    this.n = 0;
    const MAX_DIST = (ViewChunks + 1) * W.chunk;   // ViewChunks bisa berubah (Video Settings)
    for (const c of store.map.values()) {
      const dx = c.x + 0.5 - cam[0], dz = c.z + 0.5 - cam[2];
      if (dx * dx + dz * dz > MAX_DIST * MAX_DIST) continue;
      if (Math.max(Math.abs((c.x >> 4) - pcx), Math.abs((c.z >> 4) - pcz)) >= DetailChunks) continue;   // mendekati tepi simulasi: chest (non-solid) disembunyikan
      if (!boxVisible([c.x - 1, c.y, c.z - 1, c.x + 2, c.y + 2, c.z + 2])) continue;   // lebih besar: tutup terbuka + double
      const f = 1 - c.open;
      this.emit(c, (1 - f * f * f) * LID_MAX_ANGLE);
    }
    if (this.n === 0) return;
    const gl = this.gl;
    this.res.use(camera);                       // program blok + uniform kamera/kabut/cahaya
    gl.bindTexture(gl.TEXTURE_2D, this.texture); // ganti atlas blok dengan atlas chest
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
