import { Registry } from "../../core/registry/registry.js";

// Definisi efek layar penuh (post-processing): { id, order?, create(ctx) -> pass }
//   pass.active(ctx)  true = efek dijalankan frame ini (semua tidak aktif = dunia digambar langsung ke layar, tanpa biaya tambahan)
//   pass.apply(fx)    menggambar satu lintasan; fx lihat PostFx.run. Pemasang target (framebuffer) diurus PostFx.
//   pass.dispose()    (opsional) membuang program/tekstur milik pass
//   order             urutan lintasan (kecil = lebih dulu)
export const PostFxRegistry = new Registry("PostFx", def => {
  if (typeof def.create !== "function") return "create(ctx) wajib berupa fungsi";
  return null;
});
