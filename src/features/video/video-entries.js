import { Options } from "../../core/options/options.js";
import { VideoSettings, FPS, PARTICLES } from "./video-settings.js";
import { REDUCE } from "./idle-fps.js";

// Daftar semua opsi layar Video Settings (urutan = urutan tampil). Aktif atau tidaknya ditentukan SATU hal: ada tidaknya aksi.
//   slider: min, max, step?, value(ctx) -> angka, fmt(v, ctx) -> teks tombol, set(ctx, v)?
//   cycle : text(ctx) -> teks tombol, next(ctx)?
//   Tanpa set/next = game belum punya fiturnya = tombol disabled (teksnya menampilkan keadaan game saat ini).
//   deferred? = slider berat (jarak, hujan): nilai baru dipakai SAAT JARI DILEPAS, bukan di tiap langkah geser
//   keys? = kata kunci tambahan untuk kolom cari; can(ctx)? = syarat tambahan (mis. peramban mendukung layar penuh); tip = teks tooltip (tahan jari / arahkan mouse) - HEMAT: hanya opsi yang tidak jelas dari namanya, jangan semua; wide = selebar dua kolom.
//   warn? = peringatan (merah) di bawah tooltip, mis. opsi yang membebani perangkat.
// Mengaktifkan opsi lain nanti: tambahkan set/next (dan setter-nya di video-settings.js), tidak perlu menyentuh layar.
export const SECTIONS = Object.freeze(["Display", "GPU & Graphics", "Quality & Performance", "Preferences"]);

const onOff = v => (v ? "ON" : "OFF");
const PARTICLE_LABEL = { all: "All", decreased: "Decreased", minimal: "Minimal" };
const BUILDER_LABEL = { main: "Main Thread", blocking: "Fully Blocking" };
const FILTER_LABEL = { none: "None", standard: "Standard" };
const REDUCE_LABEL = { minimised: "Minimised", afk: "AFK" };
const ATTACK_MODES = ["off", "crosshair", "hotbar"];
const ATTACK_LABEL = { off: "Off", crosshair: "Crosshair", hotbar: "Hotbar" };
const attackMode = c => (c.options && c.options.controls && c.options.controls.attackIndicator) || "crosshair";
const PRESET_LABEL = { auto: "Auto", low: "Low", mid: "Medium", high: "High" };
const cap = v => (+v.toFixed(2)) + "x";
const brightLabel = v => (v === 0 ? "Moody" : v === 50 ? "Default" : v === 100 ? "Bright" : v + "%");
const guiMax = () => {
  const d = window.devicePixelRatio || 1;
  return Math.max(1, Math.min(Math.floor(Math.round(window.innerWidth * d) / 240), Math.floor(Math.round(window.innerHeight * d) / 190)));
};
const slider = o => Object.assign({ type: "slider" }, o);
const cycle = o => Object.assign({ type: "cycle" }, o);

export const ENTRIES = Object.freeze([
  // ---- Display ----
  slider({ id: "exclusiveMode", section: "Display", name: "Exclusive Fullscreen Mode", wide: true, min: 0, max: 1, value: () => 0,
    fmt: () => "Exclusive Fullscreen Mode: Current", tip: "This setting only takes effect when Exclusive Fullscreen is enabled." }),
  slider({ id: "maxFps", keys: "fps frame rate limit", section: "Display", name: "Max Framerate", min: FPS.min, max: FPS.max, step: FPS.step, value: c => c.video.fps,
    fmt: v => "Max Framerate: " + (v >= FPS.max ? "Unlimited" : v + " fps"), set: (c, v) => c.video.setFps(v) }),
  cycle({ id: "vsync", section: "Display", name: "VSync", keys: "sync tearing", text: c => "VSync: " + onOff(c.video.vsync), next: c => c.video.setVsync(!c.video.vsync) }),
  slider({ id: "lockFps", keys: "fps lock limit 300 400 500 1000 2000 3000 4000 uncap", section: "Display", name: "Lock FPS", wide: true, min: 200, max: 4000, step: 100, value: c => c.video.lockFps || 200,
    fmt: v => v < 300 ? "Lock FPS: OFF" : "Lock FPS: " + v, set: (c, v) => c.video.setLockFps(v),
    tip: "Holds the game at a fixed FPS from 300 up to 4000. It replaces Max Framerate, Force FPS and VSync while it is on. Drag to the far left for OFF.",
    warn: "Warning: high values keep the CPU at 100%, heat up the phone, drain the battery and can make the game and the whole device lag. The screen still shows only one frame per refresh. Try 300-500 first." }),
  cycle({ id: "forceFps", keys: "fps 200 unlock uncap boost", section: "Display", name: "Force FPS", text: c => "Force FPS: " + onOff(c.video.forceFps),
    next: c => c.video.setForceFps(!c.video.forceFps),
    tip: "Draws frames faster than the screen refreshes, held between 200 and 300 fps. Lock FPS replaces it when set. Extra frames are not shown and use more battery." }),
  cycle({ id: "reduceFps", keys: "idle afk minimized battery power", section: "Display", name: "Reduce FPS When", text: c => "Reduce FPS When: " + REDUCE_LABEL[c.video.reduceFps],
    next: c => c.video.setReduceFps(REDUCE[(REDUCE.indexOf(c.video.reduceFps) + 1) % REDUCE.length]),
    tip: "Minimised: 10 fps when hidden. AFK: also 30 fps after 1 min without input, 10 fps after 10 min." }),
  cycle({ id: "guiScale", keys: "size interface ui hud menu", section: "Display", name: "GUI Scale", text: c => "GUI Scale: " + (c.options.guiScale > 0 ? c.options.guiScale : "Auto"),
    next: c => {   // Auto -> 1 -> 2 -> ... -> maks -> Auto; berlaku untuk SEMUA screen (ditata ulang seketika)
      const cur = c.options.guiScale, max = guiMax();
      Options.setGuiScale(c.options, cur >= max ? 0 : cur + 1);
      c.screens.resize();
    } }),
  cycle({ id: "fullscreen", keys: "full screen window", section: "Display", name: "Fullscreen", text: c => "Fullscreen: " + onOff(c.video.fullscreen),
    next: c => c.video.toggleFullscreen(), can: () => VideoSettings.canFullscreen }),
  cycle({ id: "exclusiveFs", keys: "keyboard lock esc", section: "Display", name: "Exclusive Fullscreen", text: c => "Exclusive Fullscreen: " + onOff(c.video.exclusiveFs),
    next: c => c.video.setExclusiveFs(!c.video.exclusiveFs), can: () => VideoSettings.canFullscreen && VideoSettings.canKeyboardLock }),
  slider({ id: "brightness", keys: "gamma dark light moody bright", section: "Display", name: "Brightness", min: 0, max: 100, value: c => c.video.brightness,
    fmt: v => "Brightness: " + brightLabel(v), set: (c, v) => c.video.setBrightness(v) }),
  cycle({ id: "graphicsApi", section: "Display", name: "Graphics API", text: () => "Graphics API: WebGL2" }),

  // ---- Quality & Performance ----
  slider({ id: "preset", section: "Quality & Performance", name: "Preset", wide: true, min: 0, max: 3, value: () => 3, fmt: () => "Preset: Custom" }),
  slider({ id: "biomeBlend", section: "Quality & Performance", name: "Biome Blend", min: 0, max: 7, value: c => c.video.biomeBlend,
    fmt: v => "Biome Blend: " + (v === 0 ? "OFF" : `${2 * v + 1}x${2 * v + 1}` + (v === 1 ? " (Fast)" : v === 2 ? " (Normal)" : "")), set: (c, v) => c.video.setBiomeBlend(v) }),
  slider({ id: "renderDistance", deferred: true, section: "Quality & Performance", name: "Render Distance", keys: "view range", min: 2, max: 16, value: c => c.video.renderDistance,
    fmt: v => `Render Distance: ${v} Chunks`, set: (c, v) => c.video.setRenderDistance(v) }),
  cycle({ id: "chunkBuilder", keys: "chunk build thread blocking", section: "Quality & Performance", name: "Chunk Builder", text: c => "Chunk Builder: " + BUILDER_LABEL[c.video.chunkBuilder],
    next: c => c.video.setChunkBuilder(c.video.chunkBuilder === "main" ? "blocking" : "main") }),
  slider({ id: "simulationDistance", deferred: true, section: "Quality & Performance", name: "Simulation Distance", min: 2, max: 16, value: c => c.video.simulationDistance,
    fmt: v => `Simulation Distance: ${v} Chunks`, set: (c, v) => c.video.setSimulationDistance(v) }),
  cycle({ id: "smoothLighting", keys: "light ambient occlusion ao", section: "Quality & Performance", name: "Smooth Lighting", text: c => "Smooth Lighting: " + onOff(c.video.smoothLighting),
    next: c => c.video.setSmoothLighting(!c.video.smoothLighting) }),
  cycle({ id: "clouds", keys: "cloud sky", section: "Quality & Performance", name: "Clouds", text: c => "Clouds: " + (c.video.clouds ? "Fast" : "OFF"),
    next: c => c.video.setClouds(!c.video.clouds) }),
  cycle({ id: "particles", keys: "particle effects", section: "Quality & Performance", name: "Particles", text: c => "Particles: " + PARTICLE_LABEL[c.video.particles],
    next: c => c.video.setParticles(PARTICLES[(PARTICLES.indexOf(c.video.particles) + 1) % PARTICLES.length]) }),
  slider({ id: "mipmapLevels", keys: "mipmap texture distance", section: "Quality & Performance", name: "Mipmap Levels", min: 0, max: 4, value: c => c.video.mipmapLevels,
    fmt: v => "Mipmap Levels: " + (v === 0 ? "OFF" : v), set: (c, v) => c.video.setMipmapLevels(v) }),
  cycle({ id: "entityShadows", keys: "shadow", section: "Quality & Performance", name: "Entity Shadows", text: c => "Entity Shadows: " + onOff(c.video.entityShadows),
    next: c => c.video.setEntityShadows(!c.video.entityShadows) }),
  slider({ id: "entityDistance", keys: "entities items drops", section: "Quality & Performance", name: "Entity Distance", min: 50, max: 500, step: 5, value: c => c.video.entityDistance,
    fmt: v => `Entity Distance: ${v}%`, set: (c, v) => c.video.setEntityDistance(v) }),
  slider({ id: "menuBlur", section: "Quality & Performance", name: "Menu Background Blur", min: 0, max: 10, value: () => 0, fmt: () => "Menu Background Blur: OFF" }),
  slider({ id: "lowPolyDistance", keys: "lod level of detail lowpoly", section: "Quality & Performance", name: "Low Poly Distance", min: 1, max: 17, value: c => c.video.lowPolyDistance,
    fmt: v => "Low Poly Distance: " + (v > 16 ? "OFF" : v + " Chunks"), set: (c, v) => c.video.setLowPolyDistance(v) }),
  cycle({ id: "fog", keys: "mist distance", section: "Quality & Performance", name: "Fog", text: c => "Fog: " + onOff(c.video.fog),
    next: c => c.video.setFog(!c.video.fog) }),
  cycle({ id: "sky", keys: "sky dome background", section: "Quality & Performance", name: "Sky", text: c => "Sky: " + onOff(c.video.sky),
    next: c => c.video.setSky(!c.video.sky) }),
  cycle({ id: "flashSky", keys: "sunrise sunset glow dawn dusk", section: "Quality & Performance", name: "Flash Sky", text: c => "Flash Sky: " + onOff(c.video.flashSky),
    next: c => c.video.setFlashSky(!c.video.flashSky) }),
  cycle({ id: "skyGradient", keys: "gradient horizon band", section: "Quality & Performance", name: "Gradients Sky", text: c => "Gradients Sky: " + onOff(c.video.skyGradient),
    next: c => c.video.setSkyGradient(!c.video.skyGradient) }),
  cycle({ id: "starsBlink", keys: "twinkle flicker stars", section: "Quality & Performance", name: "Stars Blink", text: c => "Stars Blink: " + onOff(c.video.starsBlink),
    next: c => c.video.setStarsBlink(!c.video.starsBlink) }),
  cycle({ id: "stars", keys: "night sky", section: "Quality & Performance", name: "Stars", text: c => "Stars: " + onOff(c.video.stars),
    next: c => c.video.setStars(!c.video.stars) }),
  slider({ id: "particleDistance", keys: "particles block fragments", section: "Quality & Performance", name: "Particle Distance", min: 4, max: 64, step: 2, value: c => c.video.particleDistance,
    fmt: v => "Particle Distance: " + (v >= 64 ? "Unlimited" : v + " Blocks"), set: (c, v) => c.video.setParticleDistance(v) }),
  cycle({ id: "sunMoon", keys: "sun moon sky", section: "Quality & Performance", name: "Sun/Moon", text: c => "Sun/Moon: " + onOff(c.video.sunMoon),
    next: c => c.video.setSunMoon(!c.video.sunMoon) }),
  slider({ id: "cloudDistance", keys: "clouds sky", section: "Quality & Performance", name: "Cloud Distance", min: 2, max: 128, value: c => c.video.cloudDistance,
    fmt: v => "Cloud Distance: " + (v <= 2 ? "Auto" : v + " Chunks"), set: (c, v) => c.video.setCloudDistance(v) }),
  cycle({ id: "seeThroughLeaves", section: "Quality & Performance", name: "See-Through Leaves", text: () => "See-Through Leaves: OFF" }),
  cycle({ id: "improvedTransparency", keys: "fade alpha", section: "Quality & Performance", name: "Improved Transparency", text: c => "Improved Transparency: " + onOff(c.video.improvedTransparency),
    next: c => c.video.setImprovedTransparency(!c.video.improvedTransparency) }),
  cycle({ id: "textureFiltering", keys: "texture smooth filter", section: "Quality & Performance", name: "Texture Filtering", text: c => "Texture Filtering: " + FILTER_LABEL[c.video.textureFiltering],
    next: c => c.video.setTextureFiltering(c.video.textureFiltering === "none" ? "standard" : "none") }),
  slider({ id: "anisotropic", keys: "texture oblique angle", section: "Quality & Performance", name: "Anisotropic Filtering", min: 0, max: 4, value: c => c.video.anisotropic,
    fmt: v => "Anisotropic Filtering: " + (v === 0 ? "OFF" : 2 ** v + "x"), set: (c, v) => c.video.setAnisotropic(v), can: c => c.video.canAniso }),
  // ---- GPU & Graphics ----
  cycle({ id: "graphicsPreset", keys: "gpu preset low medium high quality", section: "GPU & Graphics", name: "Graphics Preset",
    text: c => "Graphics Preset: " + PRESET_LABEL[c.video.gpuPreset] + (c.video.gpuPreset === "auto" ? " (" + PRESET_LABEL[c.video.gpuTier] + ")" : ""), next: c => c.video.nextPreset(),
    tip: "Auto follows the GPU the game detected (shown in brackets). Low, Medium and High set view distance, particles, shadows and transparency together and change the pixel density limit." }),
  slider({ id: "renderResolution", keys: "gpu resolution scale render", section: "GPU & Graphics", name: "Render Resolution", min: 50, max: 100, step: 5, value: c => c.video.renderScale,
    fmt: v => "Render Resolution: " + v + "%", set: (c, v) => c.video.setRenderScale(v) }),
  cycle({ id: "maxDensity", keys: "gpu pixel density dpr", section: "GPU & Graphics", name: "Max Pixel Density",
    text: c => "Max Pixel Density: " + (c.video.maxDensity > 0 ? cap(c.video.maxDensity) : "Auto (" + cap(c.video.densityCap) + ")"), next: c => c.video.nextDensity(),
    tip: "Limits how many screen pixels the 3D world is drawn at. Phones report 1.4x to 3x, and every step up costs about double the GPU work. Auto picks the limit for your GPU." }),
  cycle({ id: "dynamicRes", keys: "gpu dynamic resolution fps stable", section: "GPU & Graphics", name: "Dynamic Resolution", text: c => "Dynamic Resolution: " + onOff(c.video.dynamicRes), next: c => c.video.setDynamicRes(!c.video.dynamicRes),
    tip: "Lowers the render size when the GPU cannot keep up and raises it again when there is room. Turn it off to keep a fixed resolution." }),
  cycle({ id: "shaderPacks", keys: "shader shaders pack miniature light fog", section: "GPU & Graphics", name: "Shaders packs", wide: true, text: () => "Shaders packs...", next: c => c.screens.replace("shaderpacks"),
    tip: "Choose a shader pack and tune it. Changes apply at once to the world blocks." }),
  cycle({ id: "perfInfo", keys: "performance info fps how it works readme stats", section: "GPU & Graphics", name: "Performance Info", wide: true, text: () => "Performance Info...", next: c => c.screens.replace("performance") }),

  slider({ id: "weatherRadius", deferred: true, keys: "rain weather effects", section: "Quality & Performance", name: "Weather Effect Radius", min: 0, max: 10, value: c => c.options.weatherRadius,
    fmt: v => "Weather Effect Radius: " + (v === 0 ? "OFF" : v), set: (c, v) => c.video.setWeatherRadius(v) }),

  // ---- Preferences ----
  cycle({ id: "autosave", section: "Preferences", name: "Autosave Indicator", text: () => "Autosave Indicator: OFF" }),
  cycle({ id: "vignette", section: "Preferences", name: "Show Vignette", text: () => "Show Vignette: OFF" }),
  cycle({ id: "attackIndicator", section: "Preferences", name: "Attack Indicator", keys: "cooldown crosshair hotbar",
    text: c => "Attack Indicator: " + ATTACK_LABEL[attackMode(c)],
    next: c => {   // sama dengan Controls > Attack Indicator: Off -> Crosshair -> Hotbar
      const o = c.options.controls;
      o.attackIndicator = ATTACK_MODES[(ATTACK_MODES.indexOf(attackMode(c)) + 1) % ATTACK_MODES.length];
      Options.saveControls(c.options);
    } }),
  slider({ id: "chunkFade", deferred: true, section: "Preferences", name: "Chunk Fade", min: 0, max: 20, value: c => c.video.chunkFade,
    fmt: v => v === 0 ? "Chunk Fade: None" : `Chunk Fade: ${(v / 10).toFixed(1)}s`, set: (c, v) => c.video.setChunkFade(v) })
]);

export function isEnabled(e, ctx) {
  const act = e.type === "slider" ? e.set : e.next;
  return typeof act === "function" && (!e.can || e.can(ctx));
}
