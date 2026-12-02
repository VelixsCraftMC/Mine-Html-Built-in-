// Penempatan kontrol HUD secara murni (tanpa DOM): anchor + offset dalam "unit" -> kotak piksel.
// Satu unit = kelipatan bulat piksel tekstur kontrol (22 px) sesuai ukuran layar, jadi pixel-art tetap tajam.

// Titik jangkar [fraksi x, fraksi y]. Pivot elemen = titik yang sama (kanan-bawah menempel ke kanan-bawah).
export const ANCHORS = Object.freeze({
  "top-left": [0, 0], "top-center": [0.5, 0], "top-right": [1, 0],
  "center-left": [0, 0.5], "center": [0.5, 0.5], "center-right": [1, 0.5],
  "bottom-left": [0, 1], "bottom-center": [0.5, 1], "bottom-right": [1, 1]
});

const TEXTURE_PX = 22;
const FIT_DEV_PX = 180; // sisi pendek layar (piksel perangkat) per 1 piksel-tekstur perangkat; ponsel 1080 px -> 6 (+2 px toleransi pembulatan innerHeight saat zoom)

function deviceRatio() {
  const d = window.devicePixelRatio || 1;
  return d > 0 ? d : 1;
}

export class HudLayout {
  // w, h = ukuran CSS px. Skala dihitung dari piksel PERANGKAT (w*dpr), jadi zoom browser (25%..100%) tidak mengubah
  // ukuran tombol secara fisik, dan satu langkah skala = bilangan bulat piksel perangkat (pixel-art tetap tajam).
  static metrics(w, h) {
    const dpr = deviceRatio();
    const k = Math.max(2, Math.floor((Math.round(Math.min(w, h) * dpr) + 2) / FIT_DEV_PX)); // piksel perangkat per piksel tekstur
    const unit = TEXTURE_PX * k / dpr;                                    // CSS px (bisa pecahan; dibulatkan di resolve)
    return { unit, margin: Math.round(unit * 0.5 * dpr) / dpr, dpr };
  }

  // def: { anchor, offset:[dx,dy] (unit; kanan/bawah positif), size (unit) | sizePx, offsetPx:[dx,dy], marginPx, hb (dengan anchor bottom-center) }
  // Mengembalikan kotak { x, y, w, h } dalam piksel layar.
  static resolve(def, m, w, h) {
    const a = ANCHORS[def.anchor || "bottom-left"] || ANCHORS["bottom-left"];
    const size = def.sizePx !== undefined ? def.sizePx : (def.size === undefined ? 1 : def.size) * m.unit;
    const margin = def.marginPx !== undefined ? def.marginPx : m.margin;
    const off = def.offset || [0, 0];
    const offPx = def.offsetPx || [0, 0];
    const hb = def.hb ? (m.hb || 0) + size / 2 : 0; // hb: tempel di kanan hotbar (m.hb = jarak tengah -> tepi kanan hotbar)
    const x = margin + a[0] * (w - 2 * margin) - a[0] * size + off[0] * m.unit + offPx[0] + hb;
    const y = margin + a[1] * (h - 2 * margin) - a[1] * size + off[1] * m.unit + offPx[1];
    const d = m.dpr || 1, snap = v => Math.round(v * d) / d; // kunci ke piksel perangkat, bukan piksel CSS
    return { x: snap(x), y: snap(y), w: snap(size), h: snap(size) };
  }
}
