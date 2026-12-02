import { Options } from "../../core/options/options.js";
import { LayerRegistry } from "../../world/layer-registry.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { setViewSettings } from "../blocks/config.js";
import { IdleFps } from "./idle-fps.js";
import { fpsCap, FPS_CAP } from "../../app/game-loop.js";
import { PRESETS, PRESET_LIST, DENSITY_LIST, effectiveTier, tierDprCap, tierMinScale } from "../../core/platform/gpu-profile.js";

export const FPS = Object.freeze({ min: 10, max: 260, step: 10 });   // posisi slider; max = Unlimited (options.maxFps = 0)
export const PARTICLES = Object.freeze(["all", "decreased", "minimal"]);
const DENSITY = Object.freeze({ all: 1, decreased: 0.5, minimal: 0.25 });

// Pengaturan yang benar-benar berfungsi di layar Video Settings. Setiap setter mengubah options, menerapkan efeknya ke game
// yang sedang berjalan, lalu menyimpan ke localStorage. Opsi video yang game-nya belum punya fiturnya tidak ada di sini:
// di video-entries.js entri tanpa set/next otomatis tampil disabled. Dipasang di ctx.video; loop/perf diberikan app lewat attach().
export class VideoSettings {
  constructor(ctx) {
    this.ctx = ctx;
    this.loop = null;
    this.perf = null;
    this.idle = new IdleFps(() => this.applyFps());   // Reduce FPS When: batas tambahan saat tersembunyi / AFK
    this.onFsChange = () => this.applyExclusive();    // keluar/masuk layar penuh: kunci keyboard ikut dipasang/dilepas
    document.addEventListener("fullscreenchange", this.onFsChange);
  }

  attach(loop, perf) {
    this.loop = loop;
    this.perf = perf;
  }

  get o() { return this.ctx.options; }

  save() { Options.saveVideo(this.o); }

  // Terapkan semua nilai tersimpan ke game (dipanggil sekali setelah dunia dan loop jadi)
  applyAll() {
    this.applyFps();
    this.applyClouds();
    this.applyParticles();
    this.applyShadows();
    this.applyVsync();
    this.applyFps();
    this.applyGpu();
    this.applyView();
    this.applyBrightness();
    this.applyTexture();
    this.applyCloudDistance();
    this.applySunMoon();
    this.applyStars();
    this.applySky();
    this.applyParticleDistance();
    this.applyShaderPack();
    this.idle.start(this.o.video.reduceFps);
    this.applyExclusive();
  }

  dispose() {
    this.idle.stop();
    document.removeEventListener("fullscreenchange", this.onFsChange);
    try { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch (err) { /* abaikan */ }
  }

  // --- Shaders packs...: pack aktif + pengaturannya. "off" = VulkanGL bawaan. Mengganti pack membuat ulang program blok seketika ---
  get shaderPack() { return this.o.video.shaderPack; }
  shaderOpt(key) { return this.o.video[key]; }
  setShaderPack(id) { this.o.video.shaderPack = id; this.applyShaderPack(); this.save(); }
  setShaderOpt(key, v) { this.o.video[key] = v; this.applyShaderPack(); this.save(); }
  applyShaderPack() {
    const v = this.o.video;
    ShaderPack.setSettings({ light: v.shaderLight, shadowDark: v.shaderShadowDark, shadowBlue: v.shaderShadowBlue, fog: v.shaderFog, flat: v.shaderFlat, shadows: v.shaderShadows, shadowRes: v.shaderShadowRes, shadowDist: v.shaderShadowDist });
    ShaderPack.use(v.shaderPack === "off" ? ShaderPack.defaultId : v.shaderPack);
    if (v.shaderPack !== "off" && ShaderPack.activeId !== v.shaderPack) v.shaderPack = "off";   // pack gagal dikompilasi: ShaderPack sudah kembali ke VulkanGL
  }

  // --- Reduce FPS When: "minimised" (10 fps saat tersembunyi) atau "afk" (30 fps setelah 1 mnt tanpa input, 10 fps setelah 10 mnt) ---
  get reduceFps() { return this.o.video.reduceFps; }
  setReduceFps(mode) { this.o.video.reduceFps = mode; this.idle.setMode(mode); this.save(); }

  // --- Brightness 0..100 (50 = bawaan). Hanya dunia 3D (kanvas WebGL); menu DOM tidak ikut. Di 50 filter dilepas (tanpa biaya) ---
  get brightness() { return this.o.video.brightness; }
  setBrightness(n) { this.o.video.brightness = Math.max(0, Math.min(100, Math.round(n))); this.applyBrightness(); this.save(); }
  applyBrightness() {
    const cv = this.ctx.glContext && this.ctx.glContext.canvas;
    if (!cv) return;
    const b = this.o.video.brightness, f = b < 50 ? 0.7 + 0.3 * (b / 50) : 1 + 0.5 * ((b - 50) / 50);
    cv.style.filter = b === 50 ? "" : `brightness(${f.toFixed(3)})`;
  }

  // --- VSync: mati = loop tidak menunggu refresh layar (lihat GameLoop.schedule) ---
  get vsync() { return this.o.video.vsync; }
  setVsync(on) { this.o.video.vsync = !!on; this.applyVsync(); this.save(); }
  get vsyncActive() { return this.o.video.vsync && !this.o.video.forceFps && !this.o.video.lockFps; }   // VSync yang benar-benar berlaku
  applyVsync() { if (this.loop) { this.loop.force = !!(this.o.video.forceFps || this.o.video.lockFps); this.loop.setVsync(this.vsyncActive); } }

  // --- Force FPS: frame tidak menunggu refresh layar walau VSync ON; FPS (diukur) bisa 200+, tetapi layar tetap menampilkan satu frame per refresh ---
  get forceFps() { return this.o.video.forceFps; }
  setForceFps(on) { this.o.video.forceFps = !!on; this.applyVsync(); this.save(); }

  // --- Render Distance, Simulation Distance, Chunk Fade (WorldConfig diubah saat berjalan, chunk disusun ulang) ---
  get renderDistance() { return this.o.video.renderDistance; }
  get simulationDistance() { return this.o.video.simulationDistance; }
  get chunkFade() { return this.o.video.chunkFade; }   // per 0,1 detik
  setRenderDistance(n) { this.o.video.renderDistance = Math.round(n); this.applyView(); this.save(); }
  setSimulationDistance(n) { this.o.video.simulationDistance = Math.round(n); this.applyView(); this.save(); }
  setChunkFade(n) { this.o.video.chunkFade = Math.round(n); this.applyView(); this.save(); }
  // remesh = true: semua mesh dibangun ulang (hanya bila tampilan mesh berubah, mis. Smooth Lighting)
  applyView(remesh) {
    const v = this.o.video, full = v.chunkBuilder === "blocking";
    setViewSettings({ lowPoly: v.lowPolyDistance > 16 ? 1e6 : v.lowPolyDistance, fog: v.fog, render: v.renderDistance, simulation: v.simulationDistance, fadeMs: v.chunkFade * 100,
      smooth: v.smoothLighting, budgetMs: full ? Infinity : 3, genPerFrame: full ? 8 : 2, entityScale: v.entityDistance / 100, improvedTransparency: v.improvedTransparency });
    const b = this.ctx.world && this.ctx.world.get("blocks");
    if (!b) return;
    if (b.chunks) b.chunks.replan();
    if (remesh && b.terrain) b.terrain.rebuildAll();
    else if (b.terrain) b.terrain.refreshLod();   // Low Poly Distance berubah: hanya chunk yang tingkat detailnya berubah dibangun ulang
  }

  // --- Pengaturan dunia: Smooth Lighting, Chunk Builder (Main Thread = dicicil 3 ms/frame, Fully Blocking = sekaligus),
  // Entity Distance (% dari Simulation Distance), Improved Transparency (fade chunk dua lintasan) ---
  get smoothLighting() { return this.o.video.smoothLighting; }
  setSmoothLighting(on) { this.o.video.smoothLighting = !!on; this.applyView(true); this.save(); }
  get chunkBuilder() { return this.o.video.chunkBuilder; }
  setChunkBuilder(m) { this.o.video.chunkBuilder = m === "blocking" ? "blocking" : "main"; this.applyView(); this.save(); }
  get entityDistance() { return this.o.video.entityDistance; }
  setEntityDistance(n) { this.o.video.entityDistance = Math.max(50, Math.min(500, Math.round(n))); this.applyView(); this.save(); }
  get improvedTransparency() { return this.o.video.improvedTransparency; }
  setImprovedTransparency(on) { this.o.video.improvedTransparency = !!on; this.applyView(); this.save(); }

  // --- Tekstur blok: Mipmap Levels, Texture Filtering, Anisotropic Filtering (sampler atlas; tanpa unggah ulang) ---
  get mipmapLevels() { return this.o.video.mipmapLevels; }
  get textureFiltering() { return this.o.video.textureFiltering; }
  get anisotropic() { return this.o.video.anisotropic; }
  get canAniso() { const b = this.ctx.world && this.ctx.world.get("blocks"); return !!(b && b.res && b.res.maxAniso > 1); }
  setMipmapLevels(n) { this.o.video.mipmapLevels = Math.max(0, Math.min(4, Math.round(n))); this.applyTexture(); this.save(); }
  setTextureFiltering(m) { this.o.video.textureFiltering = m === "standard" ? "standard" : "none"; this.applyTexture(); this.save(); }
  setAnisotropic(n) { this.o.video.anisotropic = Math.max(0, Math.min(4, Math.round(n))); this.applyTexture(); this.save(); }
  applyTexture() {
    const b = this.ctx.world && this.ctx.world.get("blocks"), v = this.o.video;
    if (b && b.res) b.res.setFilter(v.mipmapLevels, v.textureFiltering === "standard", v.anisotropic);
  }

  // --- Low Poly Distance / LOD (chunk; 17 = OFF), Fog, Sun/Moon ---
  get lowPolyDistance() { return this.o.video.lowPolyDistance; }
  setLowPolyDistance(n) { this.o.video.lowPolyDistance = Math.max(1, Math.min(17, Math.round(n))); this.applyView(); this.save(); }
  get fog() { return this.o.video.fog; }
  setFog(on) { this.o.video.fog = !!on; this.applyView(); this.save(); }
  get sunMoon() { return this.o.video.sunMoon; }
  setSunMoon(on) { this.o.video.sunMoon = !!on; this.applySunMoon(); this.save(); }
  applySunMoon() {
    const w = this.ctx.world, on = this.o.video.sunMoon && this.o.video.sky;
    for (const id of ["sun", "moon"]) { const l = w && w.get(id); if (l) l.visible = on; }
  }

  // --- Sky (induk), Flash Sky (cahaya fajar/senja), Gradients Sky, Stars Blink. Sky mati = langit datar warna kabut dan semua lapisan langit disembunyikan ---
  get sky() { return this.o.video.sky; }
  get flashSky() { return this.o.video.flashSky; }
  get skyGradient() { return this.o.video.skyGradient; }
  get starsBlink() { return this.o.video.starsBlink; }
  setSky(on) { this.o.video.sky = !!on; this.applySky(); this.save(); }
  setFlashSky(on) { this.o.video.flashSky = !!on; this.applySky(); this.save(); }
  setSkyGradient(on) { this.o.video.skyGradient = !!on; this.applySky(); this.save(); }
  setStarsBlink(on) { this.o.video.starsBlink = !!on; this.applySky(); this.save(); }
  applySky() {
    const w = this.ctx.world, v = this.o.video;
    if (!w) return;
    const sky = w.get("sky"), glow = w.get("glow"), stars = w.get("stars");
    if (sky) { sky.enabled = v.sky; sky.gradient = v.skyGradient; }
    if (glow) glow.visible = v.sky && v.flashSky;
    if (stars) stars.blink = v.starsBlink;
    this.applyStars(); this.applySunMoon(); this.applyClouds();
  }

  // --- Stars (ON/OFF) dan Particle Distance (blok; 64 = tanpa batas) ---
  get stars() { return this.o.video.stars; }
  setStars(on) { this.o.video.stars = !!on; this.applyStars(); this.save(); }
  applyStars() { const s = this.ctx.world && this.ctx.world.get("stars"); if (s) s.enabled = this.o.video.stars && this.o.video.sky; }
  get particleDistance() { return this.o.video.particleDistance; }
  setParticleDistance(n) { this.o.video.particleDistance = Math.max(4, Math.min(64, Math.round(n))); this.applyParticleDistance(); this.save(); }
  applyParticleDistance() {
    const b = this.ctx.world && this.ctx.world.get("blocks"), d = this.o.video.particleDistance;
    if (b && b.particles) b.particles.maxDist2 = d >= 64 ? Infinity : d * d;
  }

  // --- Cloud Distance (chunk; terendah = Auto) ---
  get cloudDistance() { return this.o.video.cloudDistance; }
  setCloudDistance(n) { this.o.video.cloudDistance = Math.max(2, Math.min(128, Math.round(n))); this.applyCloudDistance(); this.save(); }
  applyCloudDistance() {
    const c = this.ctx.world && this.ctx.world.get("clouds");
    if (c && c.setDistance) c.setDistance(this.o.video.cloudDistance);
  }

  // --- Biome Blend: tersimpan di options.video.biomeBlend; belum berefek karena dunia hanya punya satu biome ---
  get biomeBlend() { return this.o.video.biomeBlend; }
  setBiomeBlend(n) { this.o.video.biomeBlend = Math.round(n); this.save(); }

  // --- Max Framerate ---
  get fps() { const f = this.o.maxFps; return f > 0 ? Math.min(f, FPS.max - 1) : FPS.max; }

  setFps(v) {
    v = Math.max(FPS.min, Math.min(FPS.max, Math.round(v)));
    this.o.maxFps = v >= FPS.max ? 0 : v;
    this.applyFps();
    this.save();
  }

  // Batas FPS efektif: maks 144 biasa, 200-300 dengan Force FPS, 300-4000 hanya dengan Lock FPS (pilihan pemain)
  get fpsLimit() { return fpsCap(this.o.maxFps, this.o.video.forceFps, this.o.video.lockFps); }

  // Lock FPS: 0 = mati, 300-4000 (kelipatan 100). Menimpa Max Framerate dan Force FPS; VSync tidak berlaku selama aktif.
  get lockFps() { return this.o.video.lockFps; }
  setLockFps(v) {
    v = Math.round(v / FPS_CAP.lockStep) * FPS_CAP.lockStep;
    this.o.video.lockFps = v < FPS_CAP.lockMin ? 0 : Math.min(v, FPS_CAP.lockMax);
    this.applyVsync();
    this.applyFps();
    this.save();
  }

  applyFps() {
    const user = 1000 / this.fpsLimit;
    const ms = Math.max(user, this.idle.capMs);   // batas terendah menang: batas pemain atau batas idle
    if (this.loop) { this.loop.minMs = ms; this.loop.due = performance.now(); }
    if (this.perf) this.perf.capMs = ms;
  }

  // --- GPU & Graphics: Graphics Preset, Render Resolution, Max Pixel Density, Dynamic Resolution ---
  // Kelas yang berlaku = preset pilihan, atau kelas GPU terdeteksi (Auto). Kelas menentukan batas dpr dan resolusi terendah dynamic resolution.
  get gpuPreset() { return this.o.video.gpuPreset; }
  get gpuTier() { return effectiveTier(this.ctx.gpu, this.o.video.gpuPreset); }
  get renderScale() { return this.o.video.renderScale; }
  get maxDensity() { return this.o.video.maxDensity; }
  get dynamicRes() { return this.o.video.dynamicRes; }
  get densityCap() { return this.o.video.maxDensity > 0 ? this.o.video.maxDensity : tierDprCap(this.gpuTier); }   // batas dpr yang benar-benar berlaku

  // Pilih preset: Low/Medium/High menimpa nilai paketnya (jarak, partikel, bayangan, transparansi); Auto hanya melepas pilihan
  setGpuPreset(p) {
    const v = this.o.video;
    v.gpuPreset = PRESET_LIST.includes(p) ? p : "auto";
    const pack = PRESETS[v.gpuPreset];
    if (pack) Object.assign(v, pack);
    this.applyGpu();
    this.applyView(true);
    this.applyParticles();
    this.applyShadows();
    this.applyParticleDistance();
    this.save();
  }
  nextPreset() { this.setGpuPreset(PRESET_LIST[(PRESET_LIST.indexOf(this.o.video.gpuPreset) + 1) % PRESET_LIST.length]); }
  setRenderScale(pct) { this.o.video.renderScale = Math.max(50, Math.min(100, Math.round(pct / 5) * 5)); this.applyGpu(); this.save(); }
  setMaxDensity(d) { this.o.video.maxDensity = DENSITY_LIST.includes(d) ? d : 0; this.applyGpu(); this.save(); }
  nextDensity() { this.setMaxDensity(DENSITY_LIST[(DENSITY_LIST.indexOf(this.o.video.maxDensity) + 1) % DENSITY_LIST.length]); }
  setDynamicRes(on) { this.o.video.dynamicRes = !!on; this.applyGpu(); this.save(); }

  applyGpu() {
    const gl = this.ctx.glContext;
    if (gl) gl.setQuality(this.densityCap, this.o.video.renderScale / 100);
    if (this.perf) this.perf.configure(this.o.dynamicResolution !== false && this.o.video.dynamicRes, Math.min(this.o.minRenderScale, tierMinScale(this.gpuTier)));
  }

  // --- Clouds ---
  get clouds() { return this.o.video.clouds; }
  setClouds(on) { this.o.video.clouds = !!on; this.applyClouds(); this.save(); }
  applyClouds() {
    const c = this.ctx.world && this.ctx.world.get("clouds");
    if (c) c.visible = this.o.video.clouds && this.o.video.sky;
  }

  // --- Particles ---
  get particles() { return this.o.video.particles; }
  setParticles(name) { if (PARTICLES.includes(name)) { this.o.video.particles = name; this.applyParticles(); this.save(); } }
  applyParticles() {
    const b = this.ctx.world && this.ctx.world.get("blocks");
    if (b && b.particles) b.particles.density = DENSITY[this.o.video.particles] || 1;
  }

  // --- Entity Shadows ---
  get entityShadows() { return this.o.video.entityShadows; }
  setEntityShadows(on) { this.o.video.entityShadows = !!on; this.applyShadows(); this.save(); }
  applyShadows() {
    const b = this.ctx.world && this.ctx.world.get("blocks");
    if (b) b.entityShadows = this.o.video.entityShadows;
  }

  // --- Weather Effect Radius: layer hujan dibuat ulang karena ukuran buffer-nya bergantung pada radius ---
  setWeatherRadius(n) {
    this.o.weatherRadius = Math.max(0, Math.min(10, Math.round(n)));
    const def = LayerRegistry.get("rain");
    if (def) this.ctx.world.add(def);
    this.save();
  }

  // --- Exclusive Fullscreen: peramban tidak punya mode eksklusif sungguhan; yang tersedia = layar penuh + Keyboard Lock
  // (tombol seperti Esc dikirim ke game; tahan Esc untuk keluar). Hanya Chrome/Edge desktop. Menyalakannya ikut masuk layar penuh. ---
  static get canKeyboardLock() { return !!(navigator.keyboard && typeof navigator.keyboard.lock === "function"); }
  get exclusiveFs() { return this.o.video.exclusiveFs && VideoSettings.canKeyboardLock; }
  setExclusiveFs(on) {
    this.o.video.exclusiveFs = !!on;
    if (on && !document.fullscreenElement) this.toggleFullscreen();   // masih di dalam gestur pengguna
    this.applyExclusive();
    this.save();
  }
  applyExclusive() {
    if (!VideoSettings.canKeyboardLock) return;
    try {
      if (this.o.video.exclusiveFs && document.fullscreenElement) {
        const p = navigator.keyboard.lock();
        if (p && p.catch) p.catch(() => { /* ditolak peramban */ });
      } else navigator.keyboard.unlock();
    } catch (err) { /* tidak didukung */ }
  }

  // --- Fullscreen (Fullscreen API peramban) ---
  static get canFullscreen() { return !!(document.fullscreenEnabled && document.documentElement.requestFullscreen); }
  get fullscreen() { return !!document.fullscreenElement; }
  toggleFullscreen() {
    try {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" });
      if (p && p.catch) p.catch(() => { /* ditolak peramban */ });
    } catch (err) { /* tidak didukung */ }
  }
}
