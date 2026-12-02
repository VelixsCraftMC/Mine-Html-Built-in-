import { Mat4 } from "../../core/math/mat4.js";
import { FullscreenQuad } from "../../shaders/RenderVulkan/fullscreen-quad.js";
import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { DepthKeep } from "./depth-keep.js";

// Rantai efek layar penuh (ctx.postfx), setara "post shader" Minecraft (Satin / post_effect).
// Selama tidak ada pass aktif, dunia digambar langsung ke kanvas (tanpa framebuffer tambahan).
// Bila ada pass aktif: dunia digambar ke framebuffer S (warna + TEKSTUR DEPTH yang bisa dibaca shader), tiap pass membaca hasil
// sebelumnya dan menulis ke P1/P2 bergantian (pass tidak pernah menulis ke S: depth-nya sedang dibaca), lalu satu blit murah
// menyalin hasilnya ke kanvas. Semua target berukuran kanvas * scale, jadi shader berat (ray-march) berjalan di resolusi lebih
// rendah di ponsel; scale turun sendiri bila FPS jatuh (penstabil Android), dan efek dimatikan aman bila framebuffer / konteks bermasalah.
//
// fx (argumen pass.apply):
//   gl, quad, width, height (ukuran target, bukan kanvas), camera, ctx
//   src       tekstur warna hasil lintasan sebelumnya     depth   tekstur depth dunia (nilai jendela 0..1, seperti DepthSampler Minecraft)
//   invProj   inverse proyeksi; view = matriks view penuh; invView = inversenya (ruang kamera -> dunia, sudah termasuk posisi kamera)
//   cam       posisi kamera di dunia [x, y, z]            draw()  menggambar segitiga layar penuh
const SCALE_BY_TIER = { software: 0.35, low: 0.5, mid: 0.7, high: 1 };
const MIN_SCALE = 0.3;
const SLOW_MS = 55;        // rata-rata frame lebih lambat dari ini (sekitar < 18 FPS) ...
const SLOW_FRAMES = 20;    // ... selama sekian frame berturut-turut = turunkan scale
const GAP_MS = 400;
// Pass "adaptive" (mod Orbital Railgun): resolusi efek dan langkah ray-march diatur sendiri agar frame time mendekati target (40 / 60 FPS).
// Tingkat 0 = penuh; tiap tingkat lebih rendah = resolusi lebih kecil + langkah ray-march lebih sedikit (fx.level). Turun cepat bila terlalu lambat,
// naik pelan (dan diberi jeda yang makin lama bila naik lalu langsung lambat lagi) supaya tidak bolak-balik.
const FX_SCALES = [1, 0.85, 0.72, 0.6, 0.5, 0.42, 0.35];
const FX_LEVELS = [1, 1, 0.85, 0.75, 0.65, 0.55, 0.5];
const FX_START = { software: 5, low: 3, mid: 1, high: 0 };
const FX_FIXED = [-1, 0, 2, 4];   // pilihan kualitas pemain: 0 = Auto, 1 = High, 2 = Medium, 3 = Low
const FX_WINDOW = 20, FX_SETTLE = 20, FX_DOWN = 1.18, FX_UP = 1.06, FX_UP_AFTER = 6;        // jeda lebih lama dari ini antar frame efek = bukan beban (jeda / tab di belakang): pengukur diulang

const BLIT_FS = `#version 300 es
precision highp float;
uniform sampler2D InSampler;
in vec2 texCoord;
out vec4 fragColor;
void main() { fragColor = vec4(texture(InSampler, texCoord).rgb, 1.0); }
`;
const BLIT_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 texCoord;
void main() { texCoord = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export class PostFx {
  constructor(ctx) {
    this.ctx = ctx;
    this.gl = ctx.glContext.getGL();
    this.entries = [];       // [{ id, order, pass }]
    this.quad = null;
    this.blitProg = null;
    this.w = 0; this.h = 0;
    this.scene = null;       // { fbo, color, depth }
    this.keep = null;        // { fbo, depth }: salinan depth dunia sebelum tangan orang pertama membersihkannya (lihat DepthKeep)
    this.snapped = false;
    this.handProg = null;
    this.fxStep = FX_START[(ctx.gpu || ctx.glContext.gpu || {}).tier] ?? 1;   // tingkat kualitas efek adaptif (indeks FX_SCALES)
    this.fxTargetMs = 1000 / 60; this.fxFixed = -1;
    this.fxLast = 0; this.fxSum = 0; this.fxCount = 0; this.fxSettle = 0; this.fxUpWins = 0;
    this.fxT = 0; this.fxLock = 0; this.fxLastUp = -1e9; this.fxFails = 0;
    this.snapFn = () => this.snapDepth();
    this.ping = [null, null];
    this.invProj = Mat4.create();
    this.invView = Mat4.create();
    const tier = (ctx.gpu || ctx.glContext.gpu || {}).tier;
    this.scale = SCALE_BY_TIER[tier] || 0.7;   // resolusi efek relatif terhadap kanvas (turun sendiri bila lambat)
    this.slow = 0; this.avg = 0; this.lastT = 0;
    this.lost = false;       // konteks WebGL hilang (ponsel menghentikan GPU): dunia digambar langsung sampai pulih
    this.broken = false;
    this.fx = {
      gl: this.gl, ctx, level: 1, quad: null, width: 0, height: 0, camera: null, src: null, depth: null,
      invProj: this.invProj, view: null, invView: this.invView, cam: [0, 0, 0],
      draw: () => FullscreenQuad.draw(this.gl, this.quad)
    };
    const canvas = ctx.glContext.canvas;
    this.onLost = e => { e.preventDefault(); this.lost = true; };
    this.onRestored = () => this.recover();
    if (canvas) {
      canvas.addEventListener("webglcontextlost", this.onLost);
      canvas.addEventListener("webglcontextrestored", this.onRestored);
    }
    this.canvas = canvas;
  }

  add(id, pass, order = 0) {
    this.remove(id);
    this.entries.push({ id, order: order || 0, pass });
    this.entries.sort((a, b) => a.order - b.order);
    return pass;
  }

  get(id) {
    const e = this.entries.find(x => x.id === id);
    return e ? e.pass : null;
  }

  remove(id) {
    const i = this.entries.findIndex(x => x.id === id);
    if (i < 0) return false;
    const pass = this.entries[i].pass;
    this.entries.splice(i, 1);
    try { if (pass && pass.dispose) pass.dispose(); } catch (err) { console.error(`[PostFx] "${id}" gagal dibuang:`, err); }
    return true;
  }

  activeList() {
    const out = [];
    for (let i = 0; i < this.entries.length; i++) {
      const p = this.entries[i].pass;
      let on = false;
      try { on = !!(p && p.active(this.ctx)); } catch (err) { console.error(`[PostFx] "${this.entries[i].id}" active() gagal:`, err); }
      if (on) out.push(this.entries[i]);
    }
    return out;
  }

  // Konteks pulih: semua objek GL lama sudah mati. Buang referensinya; pass membangun ulang programnya (reset()) saat aktif lagi.
  recover() {
    this.scene = null; this.keep = null; this.ping = [null, null]; this.quad = null; this.blitProg = null; this.handProg = null;
    this.w = this.h = 0;
    for (const e of this.entries) { try { if (e.pass && e.pass.reset) e.pass.reset(); } catch (err) { console.error(err); } }
    this.lost = false;
  }

  // Menyalin depth dunia (sekali per frame, sebelum clear pertama oleh tangan) ke this.keep
  snapDepth() {
    const gl = this.gl;
    if (this.snapped || !this.keep || !this.scene) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.scene.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.keep.fbo);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    this.snapped = true;
  }

  // Depth scene setelah tangan digambar = hanya tangan (depth dunia sudah di-clear; lihat DepthKeep). Salin piksel tangan (depth < 1) ke
  // this.keep (salinan depth dunia), menimpa depth dunia di piksel itu. Jarak tampak sama (near/far tangan = kamera), jadi bola/sinar
  // efek yang lebih jauh dari tangan tidak digambar di atas tangan, sedangkan warna efek tetap mengenai tangan.
  markHand() {
    const gl = this.gl;
    if (!this.handProg) {
      this.handProg = ShaderProgram.create(gl, BLIT_VS, `#version 300 es
precision highp float;
uniform sampler2D HandDepth;
in vec2 texCoord;
void main() {
  float d = texture(HandDepth, texCoord).r;
  if (d >= 0.999999) discard;
  gl_FragDepth = d;
}
`);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.keep.fbo);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.handProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.depth);
    gl.uniform1i(gl.getUniformLocation(this.handProg, "HandDepth"), 0);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.depthMask(true);
    FullscreenQuad.draw(gl, this.quad);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.DEPTH_TEST);
  }

  // Target FPS untuk pass adaptif (20..120) dan pilihan kualitas (0 = Auto, 1 High, 2 Medium, 3 Low)
  setFxTarget(fps) { this.fxTargetMs = 1000 / Math.max(20, Math.min(120, +fps || 60)); }

  setFxQuality(q) {
    this.fxFixed = FX_FIXED[q] === undefined ? -1 : FX_FIXED[q];
    if (this.fxFixed >= 0) this.fxStep = this.fxFixed;
  }

  // Dipanggil sekali per frame selama ada pass adaptif; mengatur this.fxStep menurut frame time nyata
  adaptFx() {
    const now = performance.now(), dt = this.fxLast ? now - this.fxLast : 0;
    this.fxLast = now;
    if (this.fxFixed >= 0) { this.fxStep = this.fxFixed; return; }
    if (!dt || dt > GAP_MS) { this.fxSum = 0; this.fxCount = 0; return; }   // jeda / tab di belakang: ukur ulang
    this.fxT += dt;
    if (this.fxSettle > 0) { this.fxSettle--; return; }   // beberapa frame setelah ganti resolusi diabaikan (realokasi buffer)
    this.fxSum += dt; this.fxCount++;
    if (this.fxCount < FX_WINDOW) return;
    const ratio = this.fxSum / this.fxCount / this.fxTargetMs;
    this.fxSum = 0; this.fxCount = 0;
    if (ratio > FX_DOWN) {
      this.fxUpWins = 0;
      if (this.fxStep < FX_SCALES.length - 1) {
        this.fxStep++; this.fxSettle = FX_SETTLE;
        if (this.fxT - this.fxLastUp < 10000) this.fxLock = this.fxT + Math.min(120000, 15000 * 2 ** this.fxFails++);   // baru naik lalu lambat lagi: tahan dulu
      }
    } else if (ratio < FX_UP) {
      if (++this.fxUpWins >= FX_UP_AFTER && this.fxStep > 0 && this.fxT >= this.fxLock) {
        this.fxStep--; this.fxLastUp = this.fxT; this.fxSettle = FX_SETTLE; this.fxUpWins = 0;
      }
    } else this.fxUpWins = 0;
  }

  // Menggantikan world.render(camera) di game loop
  render(world, camera) {
    const list = this.entries.length && !this.lost ? this.activeList() : null;
    if (!list || !list.length) { this.lastT = 0; this.fxLast = 0; world.render(camera); return; }
    const gl = this.gl;
    const dw = gl.drawingBufferWidth, dh = gl.drawingBufferHeight;
    const adaptive = list.some(e => e.pass.adaptive);   // pass adaptif (mod Orbital Railgun): resolusi + langkah ray-march menuju target FPS
    const full = !adaptive && list.some(e => e.pass.fullRes);   // pass yang minta resolusi penuh: tidak diperkecil, tidak diturunkan otomatis
    if (adaptive) this.adaptFx(); else this.fxLast = 0;
    const sc = adaptive ? FX_SCALES[this.fxStep] : full ? 1 : this.scale;
    this.fx.level = adaptive ? FX_LEVELS[this.fxStep] : 1;
    if (!this.ensure(Math.max(2, Math.round(dw * sc)), Math.max(2, Math.round(dh * sc)))) { world.render(camera); return; }
    if (full || adaptive) this.lastT = 0; else this.watch();
    const blend = gl.isEnabled(gl.BLEND), cull = gl.isEnabled(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    gl.viewport(0, 0, this.w, this.h);
    this.snapped = false;
    DepthKeep.fn = this.snapFn;
    try { world.render(camera); } finally { DepthKeep.fn = null; }
    const last = this.run(list, camera);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, dw, dh);
    this.blit(last);
    gl.bindVertexArray(null);
    gl.useProgram(null);
    for (let u = 3; u >= 0; u--) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.depthMask(true);
    if (blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    if (cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
  }

  // Penurun otomatis: frame efek yang terus lambat = resolusi efek diturunkan (tidak pernah naik lagi dalam sesi ini)
  watch() {
    const now = performance.now(), dt = this.lastT ? now - this.lastT : 0;
    this.lastT = now;
    if (!dt || dt > GAP_MS) { this.slow = 0; return; }
    this.avg += (dt - this.avg) * 0.15;
    this.slow = this.avg > SLOW_MS ? this.slow + 1 : 0;
    if (this.slow >= SLOW_FRAMES && this.scale > MIN_SCALE) {
      this.scale = Math.max(MIN_SCALE, this.scale * 0.75);
      this.slow = 0; this.avg = 0;
    }
  }

  // Menjalankan semua pass; mengembalikan tekstur hasil akhir
  run(list, camera) {
    const gl = this.gl, fx = this.fx;
    Mat4.invert(this.invProj, camera.projMatrix);
    Mat4.invert(this.invView, camera.viewMatrix);
    fx.quad = this.quad; fx.width = this.w; fx.height = this.h; fx.camera = camera; fx.view = camera.viewMatrix;
    fx.cam[0] = this.invView[12]; fx.cam[1] = this.invView[13]; fx.cam[2] = this.invView[14];
    if (this.snapped && this.keep) this.markHand();   // depth tangan masuk ke depth yang dibaca efek
    fx.depth = this.snapped && this.keep ? this.keep.depth : this.scene.depth;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    let src = this.scene.color, k = 0;
    for (let i = 0; i < list.length; i++) {
      const tgt = this.ping[k];
      gl.bindFramebuffer(gl.FRAMEBUFFER, tgt.fbo);
      gl.viewport(0, 0, this.w, this.h);
      fx.src = src;
      try { list[i].pass.apply(fx); } catch (err) { console.error(`[PostFx] "${list[i].id}" gagal:`, err); continue; }   // pass gagal: dilewati, src tetap
      src = tgt.color; k ^= 1;
    }
    return src;
  }

  // Menyalin tekstur ke kanvas (LINEAR: menaikkan resolusi efek yang lebih kecil dari kanvas)
  blit(tex) {
    const gl = this.gl;
    if (!this.blitProg) this.blitProg = ShaderProgram.create(gl, BLIT_VS, BLIT_FS);
    gl.useProgram(this.blitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(this.blitProg, "InSampler"), 0);
    FullscreenQuad.draw(gl, this.quad);
  }

  // Membuat / mengubah ukuran framebuffer. false bila framebuffer tidak lengkap (perangkat tidak mendukung)
  ensure(w, h) {
    if (this.broken) return false;
    const gl = this.gl;
    if (!this.quad) this.quad = FullscreenQuad.create(gl);
    if (this.scene && this.w === w && this.h === h) return true;
    this.free();
    this.w = w; this.h = h;
    const tex = (internal, format, type, filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const make = withDepth => {
      const color = tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      const depth = withDepth ? tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST) : null;
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      return { fbo, color, depth, ok };
    };
    this.scene = make(true);
    this.ping = [make(false), make(false)];
    this.keep = this.makeKeep(tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (!this.scene.ok || !this.ping[0].ok || !this.ping[1].ok || gl.getError() === gl.OUT_OF_MEMORY) {
      console.warn("[PostFx] framebuffer tidak lengkap / memori habis: efek layar dimatikan");
      this.free();
      this.broken = true;
      return false;
    }
    return true;
  }

  // Target depth saja (tujuan blit depth). Bila perangkat menolak, null: efek memakai depth dunia langsung (tangan orang pertama bisa mengosongkannya)
  makeKeep(tex) {
    const gl = this.gl;
    const depth = tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return { fbo, color: null, depth };
    gl.deleteFramebuffer(fbo); gl.deleteTexture(depth);
    return null;
  }

  free() {
    const gl = this.gl;
    const del = t => { if (!t) return; gl.deleteFramebuffer(t.fbo); if (t.color) gl.deleteTexture(t.color); if (t.depth) gl.deleteTexture(t.depth); };
    del(this.scene); del(this.ping[0]); del(this.ping[1]); del(this.keep);
    this.scene = null; this.ping = [null, null]; this.keep = null;
  }

  dispose() {
    if (this.canvas) {
      this.canvas.removeEventListener("webglcontextlost", this.onLost);
      this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    }
    for (let i = this.entries.length - 1; i >= 0; i--) this.remove(this.entries[i].id);
    this.free();
    if (this.blitProg) ShaderProgram.dispose(this.gl, this.blitProg);
    if (this.handProg) ShaderProgram.dispose(this.gl, this.handProg);
    FullscreenQuad.dispose(this.gl, this.quad);
    this.quad = this.blitProg = null;
    this.ctx = this.gl = this.canvas = null;
  }
}
