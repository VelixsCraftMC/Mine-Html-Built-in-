import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { MeshVao } from "../../shaders/RenderVulkan/mesh-vao.js";
import { Mat4 } from "../../core/math/mat4.js";
import { MobConfig as C } from "./mob-config.js";
import { MobTypes } from "./mob-types.js";
import { buildGeoParts, buildBabyParts } from "./mob-model.js";
import { angleDiff } from "./mob.js";

const HALF_PI = Math.PI / 2;

const identity = M => { for (let i = 0; i < 16; i++) M[i] = i % 5 === 0 ? 1 : 0; };
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + angleDiff(b, a) * t;

// Sudut roboh (rad) untuk mob yang sedang mati: sqrt(waktu / deathTicks) sampai 90 derajat (LivingEntity.getFlipDegrees)
function deathRoll(m, a) {
  return Math.min(1, Math.sqrt((m.deathTime + a) / C.deathTicks)) * HALF_PI;
}

// Menggambar mob dengan shader "player" (cahaya entitas Minecraft + u_light). Model per jenis dimuat sekali (geo.json dewasa + model anak).
// Tiap mob: base = view x translate(posisi) x rotY(-yaw badan) x skala; tiap tulang = base x translate(pivot) x rotasi pose.
export class MobRenderer {
  constructor(gl) {
    this.gl = gl;
    this.program = ShaderPack.create(gl, "player");
    this.u = {};
    for (const n of ["projection", "modelView", "normalMatrix", "texture", "light", "overlay", "alpha"]) this.u[n] = gl.getUniformLocation(this.program, "u_" + n);
    gl.useProgram(this.program);
    gl.uniform1i(this.u.texture, 0);
    gl.uniform1f(this.u.alpha, 1);
    gl.uniform4f(this.u.overlay, 1, 0, 0, 0);
    this.models = new Map();   // id jenis -> { adult: parts, baby: parts, tex, babyTex }
    this.mv = Mat4.create(); this.nm = Mat4.create(); this.base = Mat4.create(); this.bone = Mat4.create(); this.bonen = Mat4.create();
    this.v = { headYaw: 0, headPitch: 0, limbPos: 0, limbSpeed: 0, flap: 0, destPos: 0 };
    this.rot = {};
    this.vec = [0, 0, 0];
    this.disposed = false;
    for (const t of MobTypes.list()) this.load(t);
  }

  async load(t) {
    const m = { adult: null, baby: null, tex: TextureLoader.load(this.gl, t.model.texture), babyTex: t.model.babyTexture ? TextureLoader.load(this.gl, t.model.babyTexture) : null };
    this.models.set(t.id, m);
    try {
      const geo = await (await fetch(t.model.geo)).json();
      if (this.disposed) return;
      m.adult = this.upload(buildGeoParts(geo, t.model.groups));
      if (t.model.babyTexture) m.baby = this.upload(buildBabyParts());
    } catch (err) {
      console.warn(`[MobRenderer] model "${t.id}" gagal dimuat:`, err);
    }
  }

  upload(parts) {
    for (const k of Object.keys(parts)) parts[k].vao = MeshVao.create(this.gl, parts[k].mesh);
    return parts;
  }

  // mobs = daftar Mob; store.alpha = bagian tick yang sudah lewat (0..1); lightOf(mob) -> 0..1
  render(camera, store, lightOf) {
    const gl = this.gl, a = store.alpha, mobs = store.mobs;
    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix4fv(this.u.projection, false, camera.projMatrix);
    const cx = store.eye[0], cy = store.eye[1], cz = store.eye[2], r2 = C.renderDist * C.renderDist;
    for (let i = 0; i < mobs.length; i++) {
      const m = mobs[i], mod = this.models.get(m.type.id);
      const parts = mod && (m.baby && mod.baby ? mod.baby : mod.adult);
      if (!parts) continue;
      const x = lerp(m.px, m.x, a), y = lerp(m.py, m.y, a), z = lerp(m.pz, m.z, a);
      if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 > r2) continue;
      gl.uniform1f(this.u.light, lightOf(m));
      gl.uniform4f(this.u.overlay, 1, 0, 0, m.hurtTime > 0 ? C.hurtAlpha : 0);   // kedip merah saat terluka (Java hurt overlay)
      gl.bindTexture(gl.TEXTURE_2D, m.baby && mod.babyTex ? mod.babyTex : mod.tex);
      this.drawMob(camera, m, parts, x, y, z, a);
    }
    gl.bindVertexArray(null);
  }

  drawMob(camera, m, parts, x, y, z, a) {
    const v = this.v, vec = this.vec, base = this.base;
    v.headYaw = lerp(m.pheadYaw, m.headYaw, a); v.headPitch = lerp(m.pheadPitch, m.headPitch, a);
    v.limbPos = lerp(m.plimbPos, m.limbPos, a); v.limbSpeed = lerp(m.plimbSpeed, m.limbSpeed, a);
    v.flap = lerp(m.oFlap, m.flap, a); v.destPos = lerp(m.oDestPos, m.destPos, a);
    const rot = m.type.pose(v, this.rot), yaw = lerpAngle(m.pyaw, m.yaw, a);
    const roll = m.dying ? deathRoll(m, a) : 0;   // roboh saat mati (LivingEntity.setupRotations): 90 derajat dalam deathTicks
    // matriks normal (hanya putaran dunia) dan modelView dasar
    Mat4.copy(base, camera.viewMatrix);
    vec[0] = x; vec[1] = y; vec[2] = z;
    Mat4.translate(base, base, vec);
    Mat4.rotateY(base, base, -yaw);
    if (roll) {   // putar di sekitar setengah tinggi badan, bukan di kaki
      vec[0] = 0; vec[1] = m.height / 2; vec[2] = 0; Mat4.translate(base, base, vec);
      Mat4.rotateZ(base, base, roll);
      vec[1] = -m.height / 2; Mat4.translate(base, base, vec);
    }
    const s = m.baby ? m.type.baby.scale : 1;
    if (s !== 1) this.scale(base, s);
    for (const k of Object.keys(parts)) {
      const p = parts[k];
      if (!p.vao) continue;
      Mat4.copy(this.mv, base);
      Mat4.translate(this.mv, this.mv, p.pivot);
      identity(this.nm);
      Mat4.rotateY(this.nm, this.nm, -yaw);
      if (roll) Mat4.rotateZ(this.nm, this.nm, roll);
      const r = rot[k];
      if (r) {
        for (const M of [this.mv, this.nm]) {
          if (r[1]) Mat4.rotateY(M, M, -r[1]);
          if (r[0]) Mat4.rotateX(M, M, -r[0]);
          if (r[2]) Mat4.rotateZ(M, M, r[2]);
        }
      }
      this.gl.uniformMatrix4fv(this.u.modelView, false, this.mv);
      this.gl.uniformMatrix4fv(this.u.normalMatrix, false, this.nm);
      MeshVao.draw(this.gl, p.vao);
    }
  }

  // M = M x scale(s) (matriks kolom-utama: kalikan 3 kolom pertama)
  scale(M, s) {
    for (let i = 0; i < 12; i++) M[i] *= s;
  }

  dispose() {
    this.disposed = true;
    const gl = this.gl;
    for (const m of this.models.values()) {
      for (const parts of [m.adult, m.baby]) if (parts) for (const p of Object.values(parts)) MeshVao.dispose(gl, p.vao);
      TextureLoader.dispose(gl, m.tex);
      if (m.babyTex) TextureLoader.dispose(gl, m.babyTex);
    }
    this.models.clear();
    ShaderProgram.dispose(gl, this.program);
    this.program = null;
  }
}
