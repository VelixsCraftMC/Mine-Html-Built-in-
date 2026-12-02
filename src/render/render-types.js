// Jenis render blok. Semua aturan ada di assets/render/index.json (digabung dengan milik mod), BUKAN di kode:
//   "types": { "<nama>": { shape: "cube" | "model", ao, opaque, cull_same, keep_lod, facing, aliases: [...] } }
// properties.render di blockstate memilih jenisnya ("solid" | "glass" | "model" | nama buatan mod; alias dikenali, mis. "sod" = model).
// Menambah jenis baru = menambah entri JSON (mod cukup membawa assets/render/index.json). Kode hanya membaca bendera ini.
const CONFIG_URL = "assets/render/index.json";

// Cadangan hanya bila berkas gagal dimuat (mis. dibuka tanpa server): kubus biasa, tanpa transform khusus.
const FALLBACK = { default_type: "solid", types: { solid: { shape: "cube", ao: true, opaque: true } }, icon: { mode: "3d" },
  display: { gui: { rotation: [30, 45, 0], scale: [0.625, 0.625, 0.625], fit_to_frame: true } } };

let config = FALLBACK;
const alias = new Map();

function index(cfg) {
  alias.clear();
  for (const [name, t] of Object.entries(cfg.types || {})) {
    alias.set(name, name);
    for (const a of t.aliases || []) alias.set(a, name);
  }
}
index(config);

export const RenderTypes = {
  // readJson(url) -> objek; dipanggil sekali oleh BlockTypes.load sebelum blockstate dibaca
  async load(readJson) {
    try {
      const cfg = await readJson(CONFIG_URL);
      if (cfg && typeof cfg === "object" && cfg.types && Object.keys(cfg.types).length) config = cfg;
    } catch (err) {
      console.warn("[Render] assets/render/index.json gagal dimuat, memakai cadangan:", err);
      config = FALLBACK;
    }
    index(config);
    return config;
  },

  get config() { return config; },
  get display() { return config.display || {}; },
  get display2d() { return config.display_2d || {}; },   // transform bawaan item datar (sprite) untuk tangan dan item jatuh
  get icon() { return config.icon || {}; },

  // Nama jenis kanonik dari properties.render (alias dikenali); tak dikenal / kosong = default_type (dengan peringatan bila salah ketik)
  name(raw) {
    if (raw === undefined || raw === null || raw === "") return config.default_type || "solid";
    const n = alias.get(String(raw));
    if (n) return n;
    console.warn(`[Render] jenis render tidak dikenal: "${raw}" (${[...alias.keys()].join(", ")})`);
    return config.default_type || "solid";
  },

  // Definisi jenis (bendera dari JSON) dengan nilai bawaan terisi
  get(name) {
    const t = (config.types && config.types[name]) || {};
    return {
      name, shape: t.shape || "cube", ao: t.ao !== false, opaque: t.opaque !== false, cull_same: !!t.cull_same,
      keep_lod: !!t.keep_lod, facing: !!t.facing
    };
  },

  // Jenis untuk sebuah blockstate. Blok entitas (chest/pintu/geo_item) memakai renderer sendiri: jenisnya tetap dicatat,
  // tetapi renderer model generik tidak dipakai (own = true).
  resolve(properties, hasElements, hasEntity) {
    let raw = properties && properties.render;
    if (raw === undefined && hasEntity) raw = "model";
    const t = this.get(this.name(raw));
    const own = hasEntity || t.shape !== "model";
    return { ...t, own, generic: t.shape === "model" && !hasEntity && hasElements };
  }
};
