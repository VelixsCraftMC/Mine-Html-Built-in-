import { DepthKeep } from "../postfx/depth-keep.js";
import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { GameClock } from "../../core/clock/game-clock.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { MeshVao } from "../../shaders/RenderVulkan/mesh-vao.js";
import { GeoParser } from "./model/geo-parser.js";
import { GeoSet } from "./model/geo-set.js";
import { BoneMesh } from "./model/bone-mesh.js";
import { CapeMesh } from "./model/cape-mesh.js";
import { BodyHelper } from "./model/body-helper.js";
import { PlayerPose } from "./player-pose.js";
import { PlayerAnimator } from "./animation/player-animator.js";
import { ArmPose } from "./animation/arm-pose.js";
import { CapePhysics } from "./animation/cape-physics.js";
import { PerspectiveMode } from "../camera/camera.js";
import { PX } from "./model/model-const.js";
import { Mat4 } from "../../core/math/mat4.js";
import { Options } from "../../core/options/options.js";
import { MoveConfig } from "../movement/config.js";
import { DeathConfig } from "../death/config.js";
import { flipDegrees, isRemoved } from "../death/death-math.js";

// [nama bone, relatif pivot?] - bagian yang bergerak dipisah agar bisa dianimasikan
const GEO_URL = "assets/models/player/geometry.json"; // satu berkas: wide, slim, jubah
const LIGHT_SMOOTH_MS = 150;
const HAND_FOV = (70 * Math.PI) / 180; // lengan memakai FOV tetap, tidak ikut opsi fov (seperti Minecraft)

const NO_ACTIONS = { consumeAttack: () => false, isMining: () => false, peekAttack: () => false }; // mati: tanpa ayunan

const BONES = {
  body: [["Body"], false],
  rightLeg: [["Right Leg"], true],
  leftLeg: [["Left Leg"], true],
  rightArm: [["Right Arm"], true],
  leftArm: [["Left Arm"], true],
  head: [["Head"], true]
};

export class PlayerRenderer {
  // opt: hasil Options.load() (skinPath, capePath); tanpa itu memakai default
  constructor(glContext, opt = Options.defaults()) {
    this.hideHand = false;   // diisi PlayerLayer: Hand in Zoom OFF + sedang zoom
    this.gl = glContext.getGL();
    this.opt = opt;
    this.program = null;
    this.u = null;
    this.meshes = {};
    this.skinTex = null;
    this.capeTex = null;
    this.slimMeshes = {};          // lengan model slim (3 px); dipakai bila profil memilih slim
    this.slim = false;
    this.shoulderY = { wide: 22, slim: 22 };   // pivot bahu (piksel model) dari geometry; slim Bedrock = 21,5
    this.geoSet = null;
    this.capeOn = false;           // jubah digambar atau tidak
    this.parts = {};               // lapisan luar skin yang tampil (profil: jacket, leftSleeve, ...); kosong = semua tampil
    this.mainLeft = false;         // Main Hand: kiri (profil)
    this.skinApplied = null;       // kanvas skin unggahan yang sedang terpasang (null = skin bawaan)
    this.capeApplied = "default";  // "default" | "none" | kanvas jubah unggahan
    this.bodyHelper = new BodyHelper();
    this.pose = new PlayerPose();
    this.animator = new PlayerAnimator();
    this.cape = new CapePhysics();
    this.handTmp = Mat4.create();
    this.handProj = Mat4.create();
    this.lastTime = GameClock.now;
    this.lightTarget = 1;    // cahaya di posisi pemain (0..1), diisi layer pemain
    this.lightNow = -1;      // nilai yang dipakai menggambar; menyusul target dengan halus (-1 = belum diisi)
    this.disposed = false;
    this.init();
  }

  init() {
    const gl = this.gl;
    this.program = ShaderPack.create(gl, "player");
    // Lokasi uniform di-cache sekali, bukan dicari setiap frame
    this.u = {
      proj: gl.getUniformLocation(this.program, "u_projection"),
      mv: gl.getUniformLocation(this.program, "u_modelView"),
      nm: gl.getUniformLocation(this.program, "u_normalMatrix"),
      tex: gl.getUniformLocation(this.program, "u_texture"),
      light: gl.getUniformLocation(this.program, "u_light"),
      overlay: gl.getUniformLocation(this.program, "u_overlay"),
      alpha: gl.getUniformLocation(this.program, "u_alpha")
    };
    gl.useProgram(this.program);
    gl.uniform1i(this.u.tex, 0);
    gl.uniform1f(this.u.light, 1);
    gl.uniform4f(this.u.overlay, 1, 0, 0, 0);
    gl.uniform1f(this.u.alpha, 1);

    const def = Options.defaults(); // skin/jubah cadangan bila file pilihan gagal dimuat
    this.skinTex = TextureLoader.load(gl, this.opt.skinPath, def.skinPath);
    this.capeTex = this.opt.capePath ? TextureLoader.load(gl, this.opt.capePath, def.capePath) : TextureLoader.createDefault(gl);
    this.capeOn = !!this.opt.capePath;
    this.meshes.cape = MeshVao.create(gl, CapeMesh.build());
    this.loadGeometry();
  }

  async loadGeometry() {
    try {
      const set = await GeoSet.load(GEO_URL);
      if (this.disposed) return;
      this.geoSet = set;
      this.buildCape(set.cape);
      if (set.wide) this.buildBody(set.wide);
      this.buildSlim(set.slim);
    } catch (err) {
      console.warn("[PlayerRenderer] Model pemain gagal dimuat:", err);
    }
  }

  // Jubah dari geometry.cape; mengganti kotak bawaan yang dibuat saat init
  buildCape(geo) {
    if (!geo) return;
    const gl = this.gl;
    MeshVao.dispose(gl, this.meshes.cape);
    this.meshes.cape = MeshVao.create(gl, CapeMesh.build(geo));
  }

  buildBody(geo) {
    const gl = this.gl, m = this.meshes;
    this.shoulderY.wide = GeoSet.shoulderY(geo);
    this.buildHands(m, geo);
    for (const key of Object.keys(BONES)) {
      const [names, rel] = BONES[key];
      m[key] = MeshVao.create(gl, BoneMesh.build(geo, names, rel, "base"));
      m[key + "O"] = MeshVao.create(gl, BoneMesh.build(geo, names, rel, "over"));   // lapisan luar (topi, jaket, lengan baju, celana)
    }
  }

  // Lengan orang pertama: arm/armO = kanan, handL/handLO = kiri (Main Hand kiri); O = lapisan lengan baju
  buildHands(m, geo) {
    const gl = this.gl;
    m.arm = MeshVao.create(gl, GeoParser.extractBoneCubes(geo, "Right Arm", "base"));
    m.armO = MeshVao.create(gl, GeoParser.extractBoneCubes(geo, "Right Arm", "over"));
    m.handL = MeshVao.create(gl, GeoParser.extractBoneCubes(geo, "Left Arm", "base"));
    m.handLO = MeshVao.create(gl, GeoParser.extractBoneCubes(geo, "Left Arm", "over"));
  }

  // Model slim hanya berbeda di lengan (3 px): bila geometry slim tidak ada, slim memakai lengan wide
  buildSlim(geo) {
    if (!geo) return;
    const gl = this.gl, m = this.slimMeshes;
    this.shoulderY.slim = GeoSet.shoulderY(geo);
    this.buildHands(m, geo);
    for (const key of ["rightArm", "leftArm"]) {
      m[key] = MeshVao.create(gl, BoneMesh.build(geo, BONES[key][0], true, "base"));
      m[key + "O"] = MeshVao.create(gl, BoneMesh.build(geo, BONES[key][0], true, "over"));
    }
  }

  // Menerapkan profil tampilan (SkinProfile): tipe lengan, skin, dan jubah. Aman dipanggil berulang; hanya yang berubah diunggah ulang.
  applyProfile(p) {
    if (!this.gl || !p) return;
    const gl = this.gl, def = Options.defaults();
    this.slim = p.slim;
    if (p.skinCanvas !== this.skinApplied) {
      this.skinApplied = p.skinCanvas;
      if (p.skinCanvas) TextureLoader.upload(gl, this.skinTex, p.skinCanvas);
      else TextureLoader.loadInto(gl, this.skinTex, this.opt.skinPath, def.skinPath);
    }
    const want = p.capeMode === "custom" && p.capeCanvas ? p.capeCanvas : (p.capeMode === "none" ? "none" : "default");
    this.capeOn = p.capeVisible;   // jubah ada DAN opsi Cape menyala
    this.parts = p.parts || {};
    this.mainLeft = p.mainHand === "left";
    if (want !== this.capeApplied) {
      this.capeApplied = want;
      if (want === "none") return;
      if (want === "default") { if (this.opt.capePath) TextureLoader.loadInto(gl, this.capeTex, this.opt.capePath, def.capePath); }
      else TextureLoader.upload(gl, this.capeTex, want);
    }
  }

  // Cahaya sekitar pemain (0..1): kecerahan level cahaya sel pemain x kecerahan waktu hari.
  setLight(v) {
    this.lightTarget = v;
  }

  // Menyusul target dalam ~0,15 dtk supaya masuk/keluar gua atau pergantian siang-malam tidak berkedip kasar
  stepLight(dt) {
    if (this.lightNow < 0) this.lightNow = this.lightTarget;
    else this.lightNow += (this.lightTarget - this.lightNow) * (1 - Math.exp(-dt / LIGHT_SMOOTH_MS));
  }

  // Campuran merah (0 = tidak ada); dipakai saat mati
  setOverlay(a) {
    const o = DeathConfig.overlay;
    this.gl.uniform4f(this.u.overlay, o[0], o[1], o[2], a);
  }

  draw(mesh, tex, mv, nm) {
    if (!mesh || !tex) return; // tex null = bagian tidak dipakai (mis. tanpa jubah)
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniformMatrix4fv(this.u.mv, false, mv);
    gl.uniformMatrix4fv(this.u.nm, false, nm);
    MeshVao.draw(gl, mesh);
  }

  // Satu bagian badan: kubus dasar + lapisan luar (bila overlay = true)
  drawPart(meshes, key, tex, mv, m, overlay) {
    this.draw(meshes[key], tex, mv[key], m[key]);
    if (overlay) this.draw(meshes[key + "O"], tex, mv[key], m[key]);
  }

  // actions (opsional): objek dengan consumeAttack() dan isMining()
  // state (opsional): PlayerState (pos, vel, crouch, moving, bob)
  // held (opsional): { active, render(camera, swing, bob), renderHand(camera, armMv) } - orang pertama: benda menggantikan lengan;
  //   orang kedua/ketiga: benda digambar di tangan kanan model
  render(camera, actions, state = null, held = null, heldOff = null) {
    if (!this.program) return;
    const gl = this.gl;
    const now = GameClock.now; // jam permainan: dt = 0 saat jeda, jadi pose dan ayunan membeku
    const dt = Math.min(now - this.lastTime, 100);
    this.lastTime = now;
    const dist = state ? Math.hypot(state.vel[0], state.vel[2]) * dt / 1000 : 0;
    const dead = !!(state && state.dead);
    if (state && state.swingQueued) { state.swingQueued = false; if (!dead) this.animator.swing.swing(); } // ayunan permintaan (buang item)
    const offPlaced = !!(state && state.swingOffQueued && !dead);   // blok baru dipasang dari tangan kiri
    if (state) state.swingOffQueued = false;
    if (dt > 0) this.animator.update(dt, dead ? NO_ACTIONS : actions, dist, offPlaced, !state || state.aimBlock); // saat jeda tidak memakai (dan tidak menghabiskan) aksi sentuh
    const side = this.mainLeft ? -1 : 1;   // Main Hand: tangan utama di sisi ini, offhand di sisi sebaliknya
    this.animator.mainLeft = this.mainLeft;
    if (held) held.side = side;
    if (heldOff) heldOff.side = -side;
    const anim = camera.mode === PerspectiveMode.FIRST_PERSON; // animasi ganti benda hanya di orang pertama
    if (held && held.update) held.update(dt, anim);
    if (heldOff && heldOff.update) heldOff.update(dt, anim);
    // Badan selalu diperbarui, termasuk saat orang pertama, seperti Minecraft
    // Memukul atau bergerak: badan menyusul arah kepala
    // Java: badan menyusul arah gerak (menyamping/maju/mundur), atau arah kepala saat memukul
    const target = BodyHelper.target(camera.yaw, state ? state.vel[0] : 0, state ? state.vel[2] : 0, this.animator.swinging);
    const sleeping = !!(state && state.sleeping && state.sleepPos);   // berbaring di bed: badan sejajar arah bed (kamera terkunci), tanpa menoleh
    let bodyYaw = this.bodyHelper.update(camera.yaw, dt, target);
    if (sleeping) bodyYaw = camera.yaw;

    if (state) this.cape.update(state.pos, bodyYaw, state.walkDist, state.bobAmt, dt);

    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    this.stepLight(dt);
    gl.uniform1f(this.u.light, this.lightNow); // model, lengan orang pertama, dan jubah ikut gelap-terang dunia
    this.setOverlay(0);

    const mesh = this.meshes, skin = this.skinTex;
    const arms = this.slim && this.slimMeshes.rightArm && this.slimMeshes.leftArm && this.slimMeshes.arm ? this.slimMeshes : mesh;
    ArmPose.shoulderY = (arms === this.slimMeshes ? this.shoulderY.slim : this.shoulderY.wide) * PX; // lengan slim berpivot sesuai geometry
    const spectator = !!(state && state.spectator);
    if (camera.mode === PerspectiveMode.FIRST_PERSON) {
      if (spectator || this.hideHand || sleeping) {
        // spectator / Hand in Zoom OFF saat zoom / tidur: tangan dan benda di tangan tidak digambar
      } else {
        if (held && held.active) held.render(camera, this.animator.swingProgress, state ? state.bob : null);
        else this.renderHandArm(camera, state, held, arms, skin, side);
        // offhand: blok di tangan kiri (kiri-bawah layar), digambar setelah tangan kanan; depth TIDAK di-clear lagi (depth tangan utama tetap utuh)
        if (heldOff && heldOff.active) heldOff.render(camera, this.animator.offProgress, state ? state.bob : null, false);
      }
    } else if (spectator) {
      this.renderGhostHead(camera, bodyYaw, state, mesh.head, skin);
    } else if (!(dead && isRemoved(state.deathTime))) { // setelah 20 tick badan hilang (diganti asap)
      const holding = !!(held && held.active); // memegang blok: lengan kanan terangkat sedikit (pose ITEM Minecraft)
      const holdingOff = !!(heldOff && heldOff.active); // blok di tangan kiri: lengan kiri ikut terangkat
      const holdR = this.mainLeft ? holdingOff : holding, holdL = this.mainLeft ? holding : holdingOff;   // lengan kanan/kiri yang terangkat
      this.pose.update(camera, bodyYaw, this.animator, state && state.crouch ? 1 : 0, sleeping ? state.sleepPos : state ? state.pos : undefined, this.cape, holdR,
        dead ? flipDegrees(state.deathTime) : 0, holdL, sleeping);
      const m = this.pose.model, mv = this.pose.modelView;
      const tint = dead || !!(state && state.hurtTime > 0), red = tint ? DeathConfig.overlay[3] : 0;
      if (tint) this.setOverlay(red); // mati atau terluka: seluruh badan memerah (jubah tidak, seperti Java)
      const P = this.parts, on = k => P[k] !== false;
      this.drawPart(mesh, "rightLeg", skin, mv, m, on("rightPants"));
      this.drawPart(mesh, "leftLeg", skin, mv, m, on("leftPants"));
      this.drawPart(mesh, "body", skin, mv, m, on("jacket"));
      this.drawPart(arms, "rightArm", skin, mv, m, on("rightSleeve"));
      this.drawPart(arms, "leftArm", skin, mv, m, on("leftSleeve"));
      if (tint) this.setOverlay(0);
      this.draw(mesh.cape, this.capeOn ? this.capeTex : null, mv.cape, m.cape);
      if (tint) this.setOverlay(red);
      this.drawPart(mesh, "head", skin, mv, m, on("hat"));
      if (tint) this.setOverlay(0);
      if (holding && held.renderHand) held.renderHand(camera, side > 0 ? mv.rightArm : mv.leftArm); // blok ikut lengan tangan utama
      if (holdingOff && heldOff.renderHand) heldOff.renderHand(camera, side > 0 ? mv.leftArm : mv.rightArm); // blok offhand ikut lengan sebaliknya
    }
    gl.bindVertexArray(null);
  }

  // Lengan kosong orang pertama (tangan kanan tanpa benda), digambar di atas semua blok
  // side: +1 lengan kanan, -1 lengan kiri (Main Hand kiri; memakai lengan kiri + lengan baju kiri)
  renderHandArm(camera, state, held, mesh, skin, side = 1) {
    const gl = this.gl;
    DepthKeep.snap();               // efek layar (bila aktif) menyalin depth dunia dulu
    gl.clear(gl.DEPTH_BUFFER_BIT); // depth di-clear agar tangan tidak pernah menembus/terpotong dinding
    const aspect = camera.projMatrix[5] / camera.projMatrix[0];
    Mat4.perspective(this.handProj, HAND_FOV, aspect, 0.05, 1000);
    gl.uniformMatrix4fv(this.u.proj, false, this.handProj);
    let h = this.pose.updateHand(this.animator.swingProgress, aspect, held && held.equip ? held.equip.progress : 1, side);
    if (state) { // tangan ikut view bobbing
      Mat4.multiply(this.handTmp, state.bob, h);
      h = this.handTmp;
    }
    const hurt = !!(state && (state.hurtTime > 0 || state.dead));
    if (hurt) this.setOverlay(DeathConfig.overlay[3]);   // terluka: tangan orang pertama ikut memerah
    this.draw(side > 0 ? mesh.arm : mesh.handL, skin, h, h);
    if (this.parts[side > 0 ? "rightSleeve" : "leftSleeve"] !== false) this.draw(side > 0 ? mesh.armO : mesh.handLO, skin, h, h);   // lengan baju ikut opsi sleeve
    if (hurt) this.setOverlay(0);
  }

  // Spectator di orang ketiga: hanya kepala yang tampak, setengah transparan (badan, lengan, kaki, jubah, benda di tangan tidak)
  renderGhostHead(camera, bodyYaw, state, head, skin) {
    if (!head) return;
    const gl = this.gl;
    this.pose.update(camera, bodyYaw, this.animator, 0, state.pos, this.cape, false, 0);
    const m = this.pose.model, mv = this.pose.modelView;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(this.u.alpha, MoveConfig.spectatorHeadAlpha);
    this.draw(head, skin, mv.head, m.head);
    gl.uniform1f(this.u.alpha, 1);
    gl.disable(gl.BLEND);
  }

  dispose() {
    this.disposed = true;
    const gl = this.gl;
    if (gl) {
      Object.values(this.meshes).forEach(m => MeshVao.dispose(gl, m));
      Object.values(this.slimMeshes).forEach(m => MeshVao.dispose(gl, m));
      TextureLoader.dispose(gl, this.skinTex);
      TextureLoader.dispose(gl, this.capeTex);
      ShaderProgram.dispose(gl, this.program);
    }
    this.meshes = {};
    this.slimMeshes = {};
    this.program = null;
    this.gl = null;
  }
}
