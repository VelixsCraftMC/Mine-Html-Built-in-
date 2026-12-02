// Kebijakan mod. Pemasangan berkas .hm (import / seret-jatuh) dibuka; membuat mod baru dari dalam game belum ada.
export const MOD_POLICY = Object.freeze({
  index: "assets/mods/index.json",     // daftar mod BAWAAN game (JSON di dalam bundel) yang dimuat saat game mulai
  upload: true,                        // import berkas .hm dari perangkat (disalin ke folder game mods/)
  create: false,                       // membuat mod baru dari dalam game
  reason: "Adding mods isn't available"
});
