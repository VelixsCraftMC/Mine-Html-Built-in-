import { ALIAS } from "./asset-alias.js";

const ROOT = "assets/";

// Pintu tunggal jalur gambar GUI. PNG yang isinya sama sudah dihapus (tools/dedupe_assets.py); jalur lama yang masih
// disebut kode atau mod diarahkan ke berkas yang dipertahankan. Jalur lain dikembalikan apa adanya.
export function assetUrl(url) {
  if (url.startsWith(ROOT)) {
    const to = ALIAS[url.slice(ROOT.length)];
    if (to) return ROOT + to;
  }
  return url;
}
