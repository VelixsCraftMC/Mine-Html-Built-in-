import { Mat4 } from "../../core/math/mat4.js";
import { EquipAnim } from "../inventory/equip-anim.js";
import { BlockLight } from "./block-light.js";
import { DepthKeep } from "../postfx/depth-keep.js";
import { itemMeshFor, drawItemMesh, disposeItemMesh } from "./entity-item-mesh.js";
import { Display } from "../../render/display.js";

const DEG = Math.PI / 180;
const HAND_FOV = 70 * DEG;       // FOV tangan tetap, tidak ikut sprint/opsi fov (seperti Minecraft)
const POS = [0.6, -0.57, -0.8]; // posisi blok di ruang kamera (kanan-bawah layar)
const SCALE = 0.43;
const X_PER_ASPECT = 0.3;       // geser X ikut rasio layar (sejajar posisi lengan)
const X_MAX_SHIFT = 0.45;
const EQUIP_DROP = 0.6;         // turun sejauh ini saat ganti benda (ItemInHandRenderer)

// Blok di tangan model pemain (kamera depan/belakang): rantai transform Minecraft Java, bukan angka tebakan.
//   ItemInHandLayer : putar X -90, putar Y 180, geser (1/16, 0,125, -0,625) dari tulang lengan (ruang model Java: Y ke bawah)
//   block.json "display.thirdperson_righthand": geser (0, 2,5, 0)/16, putar (75, 45, 0), skala 0,375
// Ruang model Java -> ruang kita = putar Z 180 (X dan Y terbalik). Entitas pemain diskalakan 15/16 (MODEL_SCALE).
const MODEL_SCALE = 0.9375;
const HAND_LAYER_POS = [1 / 16, 0.125, -0.625];
const HAND_DISPLAY = { translation: [0, 2.5 / 16, 0], rotation: [75, 45, 0], scale: [0.375, 0.375, 0.375] }; // cadangan (block.json) bila mesh tanpa display
const HAND_EQUIP_DROP = 0.35;   // turun saat ganti benda
const ZERO = [0, 0, 0], ONE = [1, 1, 1];

export class HeldBlock {
  // side awal: +1 = tangan utama (slot hotbar terpilih), -1 = offhand. isMain tetap; sisi layar (side: +1 kanan, -1 kiri; semua
  // transform dicerminkan) diatur PlayerRenderer tiap frame sesuai pengaturan Main Hand.
  constructor(gl, res, inventory, side = 1) {
    this.gl = gl;
    this.res = res;
    this.inv = inventory;
    this.isMain = side > 0;
    this.side = side;
    this.pos3 = [0, 0, 0];
    this.equip = new EquipAnim(this.current());
    this.meshes = new Map(); // numId -> mesh kubus
    this.m = Mat4.create();
    this.out = Mat4.create();
    this.proj = Mat4.create();
    this.v = [0, 0, 0];
    this.lightLevel = 15;    // diisi layer blok: level cahaya di posisi pemain
  }

  // Blok yang seharusnya ada di tangan ini sekarang (0 = kosong)
  current() {
    return this.isMain ? this.inv.selectedBlock() : this.inv.offhandBlock();
  }

  // True bila yang digambar adalah blok (lengan disembunyikan); ikut animasi ganti, bukan langsung slot terpilih
  get active() {
    return this.equip.shown !== 0;
  }

  // animate = false (kamera ketiga/depan): benda langsung berganti tanpa animasi turun-naik
  update(dtMs, animate = true) {
    if (animate) this.equip.update(dtMs, this.current());
    else this.equip.snap(this.current());
  }

  meshFor(id) {
    let mesh = this.meshes.get(id);
    if (mesh === undefined) {
      mesh = itemMeshFor(this.gl, this.res, id);   // model 3D blok entitas, atau kubus
      this.meshes.set(id, mesh);
    }
    return mesh;
  }

  // Matriks model-view blok di tangan. t = progres ayunan 0..1, bob = matriks view bobbing (opsional)
  // display = mesh.display (model entitas), entity = true bila mesh model entitas (koordinat model diputar 180 derajat dari model Java)
  matrix(t, bob, aspect = 0, display = null, entity = false) {
    const m = this.m, v = this.v, sq = Math.sqrt(t), s = this.side;
    for (let i = 0; i < 16; i++) m[i] = (i % 5 === 0) ? 1 : 0;
    const shift = aspect > 1.78 ? Math.min(X_MAX_SHIFT, (aspect - 1.78) * X_PER_ASPECT) : 0;
    v[0] = s * (POS[0] + shift - Math.sin(sq * Math.PI) * 0.4);
    v[1] = POS[1] + Math.sin(sq * 2 * Math.PI) * 0.2 - EQUIP_DROP * (1 - this.equip.progress);
    v[2] = POS[2] - Math.sin(t * Math.PI) * 0.2;
    Mat4.translate(m, m, v);
    // Ayunan (ItemInHandRenderer.applyItemArmAttackTransform): dipasang SEBELUM transform display item, urutan Java persis
    // (Y 45 + sin(t^2) * -20, Z, X, lalu Y -45). Sebelumnya ayunan diputar setelah rotasi display, jadi sprite 2D (pintu) berputar
    // pada sumbu yang salah dan tampak menipis / terbalik saat memasang blok.
    Mat4.rotateY(m, m, s * (45 + Math.sin(t * t * Math.PI) * -20) * DEG);
    Mat4.rotateZ(m, m, s * Math.sin(sq * Math.PI) * -20 * DEG);
    Mat4.rotateX(m, m, Math.sin(sq * Math.PI) * -80 * DEG);
    Mat4.rotateY(m, m, s * -45 * DEG);
    const fp = display && display[s > 0 ? "firstperson_righthand" : "firstperson_lefthand"];
    if (fp && fp.translation) {                            // display.firstperson_*hand.translation (px model / 16), sebelum rotasi dan skala
      v[0] = s * fp.translation[0] / 16; v[1] = fp.translation[1] / 16; v[2] = fp.translation[2] / 16;
      Mat4.translate(m, m, v);
    }
    const fr = fp && fp.rotation || [0, 45, 0];            // display.firstperson_*hand.rotation (bawaan dari assets/render/index.json)
    Display.rotate(Mat4, m, fr, fp && fp.rotation_pivot || ZERO, s, false, v);   // pivot rotasi (px model) bila ada
    for (let i = 0; i < 12; i++) m[i] *= SCALE;      // skala dasar tangan; skala display (relatif 0,4) per sumbu di bawah
    if (fp && fp.scale) Display.scale(Mat4, m, fp.scale.map(x => x / 0.4), fp.scale_pivot || ZERO, false, v);
    if (entity) Mat4.rotateY(m, m, Math.PI);                  // model entitas kita = model Java diputar 180 derajat
    if (!bob) return m;
    return Mat4.multiply(this.out, bob, m);
  }

  render(camera, swing, bob, clearDepth = true) {
    const mesh = this.meshFor(this.equip.shown);
    if (!mesh) return;
    const gl = this.gl, res = this.res;
    DepthKeep.snap();               // efek layar (bila aktif) menyalin depth dunia dulu
    if (clearDepth) gl.clear(gl.DEPTH_BUFFER_BIT); // tangan tidak boleh menembus dinding/tanah di depan (offhand: depth tangan utama dipertahankan)
    res.use(camera);
    const aspect = camera.projMatrix[5] / camera.projMatrix[0];
    Mat4.perspective(this.proj, HAND_FOV, aspect, 0.05, 1000);
    gl.uniformMatrix4fv(res.u.proj, false, this.proj);
    const mv = this.matrix(swing, bob, aspect, mesh.display, !!mesh.tex);
    gl.uniformMatrix4fv(res.u.view, false, mv);
    res.setNormal(camera, mv);       // shading sisi mengikuti arah dunia (bukan arah model), jadi ikut berubah saat tangan berayun
    res.setLight(BlockLight.brightness(this.lightLevel));
    drawItemMesh(gl, res, mesh);
    gl.bindVertexArray(null);
  }

  // Blok di tangan kanan model pemain. armMv = matriks model-view tulang lengan kanan (sudah termasuk ayunan dan jongkok),
  // jadi blok ikut gerak lengan. Dipanggil setelah model pemain digambar.
  renderHand(camera, armMv) {
    const mesh = this.meshFor(this.equip.shown);
    if (!mesh) return;
    const gl = this.gl, res = this.res, m = this.m, v = this.v, s = this.side;
    res.use(camera);
    Mat4.copy(m, armMv);
    v[0] = 0; v[1] = HAND_EQUIP_DROP * (1 - this.equip.progress); v[2] = 0; // ganti slot: turun di ruang model Java (Y ke bawah)
    Mat4.rotateZ(m, m, Math.PI);
    Mat4.translate(m, m, v);
    for (let i = 0; i < 12; i++) m[i] *= MODEL_SCALE;
    Mat4.rotateX(m, m, -90 * DEG);
    Mat4.rotateY(m, m, 180 * DEG);
    const hp = this.pos3;                                    // lengan kiri: geser X dibalik (ItemInHandLayer)
    hp[0] = HAND_LAYER_POS[0] * s; hp[1] = HAND_LAYER_POS[1]; hp[2] = HAND_LAYER_POS[2];
    Mat4.translate(m, m, hp);
    const md = mesh.display && mesh.display[s > 0 ? "thirdperson_righthand" : "thirdperson_lefthand"];
    const d = md ? { translation: (md.translation || ZERO).map(v => v / 16), rotation: md.rotation || ZERO, scale: md.scale || ONE } : HAND_DISPLAY;   // dari model bila ada, kalau tidak block.json
    Mat4.translate(m, m, d.translation);
    Display.rotate(Mat4, m, d.rotation, md && md.rotation_pivot || ZERO, s, false, hp);   // tangan kiri: putaran Y dan Z dibalik (ItemTransform.apply)
    Display.scale(Mat4, m, d.scale, md && md.scale_pivot || ZERO, false, hp);
    if (mesh.tex) Mat4.rotateY(m, m, Math.PI);               // model entitas (chest): bagian depan/gembok menghadap keluar, menjauhi badan pemain
    gl.uniformMatrix4fv(res.u.view, false, m);
    res.setNormal(camera, m);
    res.setLight(BlockLight.brightness(this.lightLevel));
    drawItemMesh(gl, res, mesh);
    gl.bindVertexArray(null);
  }

  dispose() {
    this.meshes.forEach(m => disposeItemMesh(this.gl, m));
    this.meshes.clear();
    this.gl = this.res = this.inv = null;
  }
}
