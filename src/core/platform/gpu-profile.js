// Profil GPU: baca nama renderer WebGL, tentukan kelas (low/mid/high/software) lalu pilih batas resolusi dan default video yang
// cocok. Nama renderer dari Chrome Android berbentuk "ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)" atau "ANGLE (Qualcomm, Adreno (TM) 610, ...)".
// Lapisan terjemahan (LTW, gl4es, Zink, VirGL) hanya terdeteksi bila namanya muncul di string renderer/vendor; Chrome biasa
// tidak membukanya, jadi di sana kelasnya ditentukan dari GPU aslinya.

const TIER_RANK = { software: 0, low: 1, mid: 2, high: 3 };

// Default video untuk sesi pertama (belum ada pengaturan tersimpan). Hanya MENURUNKAN nilai, tidak pernah menaikkan.
const CAPS = {
  software: { renderDistance: 3, simulationDistance: 2, chunkFade: 0, lowPolyDistance: 2, particleDistance: 16, particles: "minimal", entityShadows: false, improvedTransparency: false, clouds: false, smoothLighting: false },
  low:      { renderDistance: 4, simulationDistance: 3, chunkFade: 0, lowPolyDistance: 2, particleDistance: 24, particles: "decreased", entityShadows: false, improvedTransparency: false },
  mid:      { renderDistance: 6, simulationDistance: 4, chunkFade: 6, lowPolyDistance: 3 },
  high:     {}
};
const DPR_CAP = { software: 1, low: 1.5, mid: 2, high: 2 };
const MIN_SCALE = { software: 0.5, low: 0.5, mid: 0.6, high: 0.6 };
const PARTICLE_RANK = { minimal: 0, decreased: 1, all: 2 };

function tierOf(r) {
  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic/.test(r)) return "software";
  if (/mali-t\d|mali-4\d\d/.test(r)) return "low";   // Mali generasi lama (Midgard/Utgard)
  let m = /mali-g(\d+)/.exec(r);
  if (m) return +m[1] <= 52 ? "low" : +m[1] <= 76 ? "mid" : "high";
  m = /adreno[^\d]*(\d+)/.exec(r);
  if (m) { const n = +m[1]; return n <= 613 ? "low" : n <= 650 ? "mid" : "high"; }
  if (/powervr|vivante|videocore|tegra [234]\b/.test(r)) return "low";
  if (/xclipse|immortalis|apple|nvidia|geforce|radeon|intel.*(iris|arc|uhd)/.test(r)) return "high";
  return "mid";   // tidak dikenal: jangan terlalu pesimis
}

export function classifyGpu(gl) {
  let vendor = "", renderer = "";
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    vendor = String(gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR));
    renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch (err) { /* nama tidak tersedia: kelas mid */ }
  const r = (vendor + " " + renderer).toLowerCase();
  const translated = /\bltw\b|gl4es|zink|virgl|mobox/.test(r);
  const family = /mali|immortalis/.test(r) ? "Mali" : /adreno/.test(r) ? "Adreno" : /powervr/.test(r) ? "PowerVR" : /apple/.test(r) ? "Apple" : /swiftshader|llvmpipe/.test(r) ? "Software" : "Other";
  let tier = tierOf(r);
  if (translated && TIER_RANK[tier] > TIER_RANK.low) tier = "low";   // lapisan terjemahan menambah beban per draw call
  return { tier, family, translated, renderer, dprCap: DPR_CAP[tier] * (translated ? 0.85 : 1), minScale: MIN_SCALE[tier] };
}

// Turunkan default video sesuai kelas GPU. Dipanggil hanya saat belum ada pengaturan Video tersimpan.
export function applyGpuDefaults(options, gpu) {
  const v = options.video, cap = CAPS[gpu.tier];
  for (const k of Object.keys(cap)) {
    if (typeof cap[k] === "number") v[k] = Math.min(v[k], cap[k]);
    else if (k === "particles") { if (PARTICLE_RANK[cap[k]] < PARTICLE_RANK[v[k]]) v[k] = cap[k]; }
    else if (cap[k] === false) v[k] = false;
  }
  options.minRenderScale = Math.min(options.minRenderScale, gpu.minScale);
}

export function gpuLabel(gpu) {
  return `GPU profile: ${gpu.family} [${gpu.tier}]${gpu.translated ? " +translated" : ""} dpr<=${+gpu.dprCap.toFixed(2)}`;
}

// Preset Graphics (Video Settings > GPU & Graphics): nilai lengkap per kelas. "auto" tidak mengubah nilai, hanya memakai kelas GPU terdeteksi.
export const PRESETS = Object.freeze({
  low:  { renderDistance: 4, simulationDistance: 3, chunkFade: 0, lowPolyDistance: 2, particleDistance: 24, particles: "decreased", entityShadows: false, improvedTransparency: false, smoothLighting: true },
  mid:  { renderDistance: 6, simulationDistance: 4, chunkFade: 6, lowPolyDistance: 3, particleDistance: 48, particles: "all", entityShadows: true, improvedTransparency: true, smoothLighting: true },
  high: { renderDistance: 8, simulationDistance: 5, chunkFade: 7, lowPolyDistance: 4, particleDistance: 64, particles: "all", entityShadows: true, improvedTransparency: true, smoothLighting: true }
});
export const PRESET_LIST = Object.freeze(["auto", "low", "mid", "high"]);
export const DENSITY_LIST = Object.freeze([0, 1, 1.5, 2]);   // Max Pixel Density: 0 = Auto (ikut kelas GPU)

// Kelas yang berlaku: preset pilihan pemain, atau kelas GPU terdeteksi bila Auto
export const effectiveTier = (gpu, preset) => (PRESETS[preset] ? preset : gpu.tier);
export const tierDprCap = tier => DPR_CAP[tier] || 2;
export const tierMinScale = tier => MIN_SCALE[tier] || 0.6;
