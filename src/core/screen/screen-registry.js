import { Registry } from "../registry/registry.js";

// Definisi screen: { id, create(ctx, params) -> Screen, pausesGame?: boolean }
// back? = tujuan tombol Esc / Done: id screen induk (replace) atau "close" (lihat ScreenManager.back).
// pausesGame = true -> selama screen ini terbuka, dunia tidak di-update (mis. layar pause/inventori).
export const ScreenRegistry = new Registry("Screen", def =>
  typeof def.create === "function" ? null : "create(ctx, params) wajib berupa fungsi");
