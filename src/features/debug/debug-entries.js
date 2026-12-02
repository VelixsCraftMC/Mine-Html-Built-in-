// Daftar entri layar F3 (data murni). Tiap entri = satu baris/kelompok teks yang bisa diatur di layar Debug Options:
// OFF (tidak tampil) | In Overlay (tampil saat F3 dinyalakan) | Always (selalu tampil, walau F3 mati).
//   id    nama (snake_case, tampil di layar Debug Options)     side  kolom: "left" | "right"
//   gap   true = sisipkan satu baris kosong sebelum entri ini (bila sudah ada baris di atasnya)
// Urutan array = urutan tampil di layar. Isi teks tiap entri ada di debug-lines.js (kunci = id).
export const ENTRIES = Object.freeze([
  { id: "fps", side: "left" },
  { id: "chunk_render_stats", side: "left" },
  { id: "chunk_generation_stats", side: "left" },
  { id: "chunk_source_stats", side: "left" },
  { id: "entity_render_stats", side: "left" },
  { id: "texture_filtering", side: "left" },
  { id: "position", side: "left", gap: true },
  { id: "block_position", side: "left" },
  { id: "chunk_position", side: "left" },
  { id: "facing", side: "left" },
  { id: "section_relative", side: "left" },
  { id: "light", side: "left", gap: true },
  { id: "heightmap", side: "left" },
  { id: "biome", side: "left" },
  { id: "day_count", side: "left" },
  { id: "game_time", side: "left" },
  { id: "movement", side: "left" },
  { id: "debug_hints", side: "left", gap: true },
  { id: "game_version", side: "right" },
  { id: "browser", side: "right" },
  { id: "terrain_rendering", side: "right" },
  { id: "server_info", side: "right" },
  { id: "memory", side: "right", gap: true },
  { id: "detailed_memory", side: "right" },
  { id: "cpu", side: "right", gap: true },
  { id: "display", side: "right" },
  { id: "window", side: "right" },
  { id: "gpu_info", side: "right" },
  { id: "looking_at_block", side: "right", gap: true }
]);

export const MODES = Object.freeze(["off", "overlay", "always"]);
export const MODE_LABELS = Object.freeze({ off: "OFF", overlay: "In Overlay", always: "Always" });

// Profil bawaan: daftar id yang "In Overlay"; entri lain OFF.
const profile = overlay => Object.freeze(Object.fromEntries(ENTRIES.map(e => [e.id, overlay.includes(e.id) ? "overlay" : "off"])));

export const PROFILES = Object.freeze({
  default: profile(["fps", "texture_filtering", "position", "block_position", "chunk_position", "facing", "section_relative",
    "debug_hints", "game_version", "browser", "terrain_rendering", "server_info", "cpu", "display", "window", "gpu_info", "looking_at_block"]),
  performance: profile(["fps", "chunk_render_stats", "chunk_generation_stats", "chunk_source_stats", "entity_render_stats",
    "game_version", "server_info", "memory", "detailed_memory", "cpu", "gpu_info"])
});

// Nama profil yang cocok persis dengan pengaturan sekarang, atau "custom"
export function matchProfile(modes) {
  for (const name of Object.keys(PROFILES)) {
    const p = PROFILES[name];
    if (ENTRIES.every(e => (modes[e.id] || "off") === p[e.id])) return name;
  }
  return "custom";
}
