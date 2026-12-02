import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { BlockTypes } from "./block-types.js";
import { BlockAtlas } from "./block-atlas.js";
import { SkyConfig as S } from "../sky/config.js";
import { FogEnd, WorldConfig } from "./config.js";

// Program shader blok + atlas tekstur, dipakai bersama oleh terrain dan partikel.
export class BlockResources {
  constructor(gl, time = null) {
    this.gl = gl;
    this.time = time;
    this.u = {};
    this.cutout = true;          // atlas punya piksel transparan? (false = varian blockSolid tanpa discard)
    this.blockName = "block";
    this.shadow = null;          // data shadow map dari SunShadow (null = tanpa bayangan)
    this.shadowTerrain = false;  // true hanya selama TerrainMesh.render
    const atlas = this.atlas = BlockAtlas.build(BlockTypes.images);
    this.cutout = BlockResources.hasCutout(atlas.canvas);
    this.loadProgram();
    this.unsubPack = ShaderPack.onChange(() => this.loadProgram());   // Video Settings > Shaders packs...: ganti pack tanpa mulai ulang
    this.texture = TextureLoader.fromCanvas(gl, atlas.canvas, null, false); // NEAREST: pixel-art tajam
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");   // Anisotropic Filtering (bila GPU/peramban mendukung)
    this.aniso = ext || null;
    this.maxAniso = ext ? gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0;
    this.mipsBuilt = false;
    this.nm = new Float32Array(9);   // matriks normal sementara (setNormal)
    const rects = f => ({ top: atlas.rect(f.top), side: atlas.rect(f.side), bottom: atlas.rect(f.bottom) });
    // tiles[numId] = blok di dunia: { top, side, bottom, particle } rect UV di atlas + rots (daftar putaran acak, atau null)
    this.tiles = BlockTypes.defs.map(d => d && {
      ...rects(d.faces), particle: atlas.rect(d.particle), rots: d.rotations.length > 1 ? d.rotations : null,
      skip: !!(d.properties.entity && d.entityData) || !!d.modelData,   // blok entitas / model Blockbench digambar renderer sendiri, dilewati mesher
      ao: d.ao !== false, lodSkip: !!d.lodSkip   // ao false = cahaya datar (kaca, model); lodSkip = dilewati di chunk jauh
    });
    // itemTiles[numId] = bentuk item (item jatuh, blok di tangan): { top, side, bottom }, warna tetap seperti item Minecraft
    this.itemTiles = BlockTypes.defs.map(d => d && rects(d.itemFaces));
  }

  // Ada piksel hampir transparan (alfa < 0,1, ambang discard shader) di atlas? Tanpa itu discard hanya membuang early-Z.
  static hasCutout(canvas) {
    try {
      const d = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 26) return true;   // 26/255 ~ 0,1
      return false;
    } catch (err) { return true; }   // tidak bisa dibaca: pakai varian aman (alpha-test)
  }

  // (Re)buat program blok dari pack aktif. this.u diisi ulang di tempat: held-block, item-drops dll membaca res.u tiap draw.
  loadProgram() {
    const gl = this.gl;
    const old = this.program;
    this.blockName = !this.cutout && ShaderPack.has("blockSolid") ? "blockSolid" : "block";
    this.program = ShaderPack.create(gl, this.blockName);   // bila pack gagal dikompilasi, ShaderPack kembali ke VulkanGL sendiri
    if (old) ShaderProgram.dispose(gl, old);
    const loc = n => gl.getUniformLocation(this.program, n);
    Object.assign(this.u, { proj: loc("u_projection"), view: loc("u_view"), tex: loc("u_texture"),
      light: loc("u_light"), nrm: loc("u_normalMat"), fogColor: loc("u_fogColor"), fogRange: loc("u_fogRange"), alpha: loc("u_alpha") });
  }

  // Video Settings: Mipmap Levels (0-4; tile 16 px sejajar kelipatan 16, jadi tile tidak bocor ke tetangganya sampai level 4),
  // Texture Filtering (standard = penghalusan HANYA saat mengecil/jauh; membesar tetap piksel tajam) dan Anisotropic Filtering (0-4 = OFF, 2x..16x).
  setFilter(levels, standard, aniso) {
    const gl = this.gl, T = gl.TEXTURE_2D;
    gl.bindTexture(T, this.texture);
    if (levels > 0 && !this.mipsBuilt) { gl.generateMipmap(T); this.mipsBuilt = true; }
    gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, levels);
    const smooth = standard || (aniso > 0 && this.maxAniso > 1);
    const min = levels > 0 ? (smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : (standard ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    if (this.aniso) gl.texParameterf(T, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.maxAniso, aniso > 0 ? 2 ** aniso : 1));
    gl.bindTexture(T, null);
  }

  // Pasang program + atlas + kamera; draw berikutnya memakai semuanya
  use(camera) {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.u.tex, 0);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.uniform1f(this.u.light, this.time ? this.time.brightness : 1);
    gl.uniform3fv(this.u.fogColor, this.time ? this.time.fogFor(-camera.viewMatrix[2]) : S.fog); // sama dengan kabut langit
    if (WorldConfig.fog) gl.uniform2f(this.u.fogRange, FogEnd * S.fogStartRatio, FogEnd); // kabut penuh di tepi chunk yang digenerasi
    else gl.uniform2f(this.u.fogRange, 1e8, 2e8);   // Fog OFF: jarak kabut sangat jauh = tanpa kabut
    gl.uniform1f(this.u.alpha, 1);
    this.identityNormal();
    ShaderPack.bind(gl, this.blockName, this.program, { time: this.time, shadow: this.shadowTerrain ? this.shadow : null });   // uniform tambahan pack aktif (matahari, waktu, hujan)
  }

  // Normal model = normal dunia (terrain, pintu, chest): matriks identitas
  identityNormal() {
    const n = this.nm;
    n.fill(0); n[0] = n[4] = n[8] = 1;
    this.gl.uniformMatrix3fv(this.u.nrm, false, n);
  }

  // Benda tunggal (blok di tangan, item jatuh): normal model diputar ke ruang DUNIA supaya shading sisi (atas 1.0, z 0.8, x 0.6, bawah 0.5)
  // mengikuti arah sebenarnya di dunia, bukan sisi model. mv = matriks model-view benda; camera.viewMatrix = putaran kamera dunia.
  // World = putaran kamera^T * 3x3 mv, kolom dinormalkan (membuang skala).
  setNormal(camera, mv) {
    const V = camera.viewMatrix, n = this.nm;
    for (let j = 0; j < 3; j++) {
      const a = mv[j * 4], b = mv[j * 4 + 1], c = mv[j * 4 + 2];
      const x = V[0] * a + V[1] * b + V[2] * c, y = V[4] * a + V[5] * b + V[6] * c, z = V[8] * a + V[9] * b + V[10] * c;
      const l = Math.hypot(x, y, z) || 1;
      n[j * 3] = x / l; n[j * 3 + 1] = y / l; n[j * 3 + 2] = z / l;
    }
    this.gl.uniformMatrix3fv(this.u.nrm, false, n);
  }

  // Transparansi (chunk yang memudar masuk); use() mengembalikannya ke 1
  setAlpha(a) {
    this.gl.uniform1f(this.u.alpha, a);
  }

  // Pengali cahaya untuk benda tunggal (item jatuh, blok di tangan); use() mengembalikannya ke 1
  setLight(v) {
    this.gl.uniform1f(this.u.light, this.time ? v * this.time.brightness : v);
  }

  dispose() {
    if (this.unsubPack) this.unsubPack();
    TextureLoader.dispose(this.gl, this.texture);
    ShaderProgram.dispose(this.gl, this.program);
    this.texture = this.program = this.gl = null;
  }
}
