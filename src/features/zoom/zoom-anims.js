// Aset animasi zoom: assets/zoom/zoom_in.json dan zoom_out.json (daftar pilihan; dipilih di Controls > Zoom...).
// Satu animasi = { id, name, durationMs, bezier:[x1,y1,x2,y2] }: lamanya + kurva percepatan (cubic-bezier seperti CSS).
// Gagal memuat berkas = bawaan di bawah ini dipakai (game tetap jalan). Pilihan tak dikenal (aset dihapus) = animasi bawaan arah itu.
const FALLBACK = Object.freeze({
  in: { default: "smooth", animations: [
    { id: "smooth", name: "Smooth", durationMs: 260, bezier: [0.22, 1, 0.36, 1] },
    { id: "quick", name: "Quick", durationMs: 120, bezier: [0.25, 1, 0.5, 1] },
    { id: "slow", name: "Slow", durationMs: 520, bezier: [0.33, 1, 0.68, 1] },
    { id: "cinematic", name: "Cinematic", durationMs: 800, bezier: [0.65, 0, 0.35, 1] },
    { id: "bounce", name: "Bounce", durationMs: 440, bezier: [0.34, 1.56, 0.64, 1] },
    { id: "instant", name: "Instant", durationMs: 0, bezier: [0, 0, 1, 1] }
  ] },
  out: { default: "smooth", animations: [
    { id: "smooth", name: "Smooth", durationMs: 220, bezier: [0.22, 1, 0.36, 1] },
    { id: "quick", name: "Quick", durationMs: 100, bezier: [0.25, 1, 0.5, 1] },
    { id: "slow", name: "Slow", durationMs: 480, bezier: [0.33, 1, 0.68, 1] },
    { id: "cinematic", name: "Cinematic", durationMs: 800, bezier: [0.65, 0, 0.35, 1] },
    { id: "instant", name: "Instant", durationMs: 0, bezier: [0, 0, 1, 1] }
  ] }
});
const FILES = Object.freeze({ in: "assets/zoom/zoom_in.json", out: "assets/zoom/zoom_out.json" });
const MAX_MS = 3000;

// cubic-bezier(x1, y1, x2, y2): p (0..1 waktu) -> kemajuan (y boleh > 1 = melampaui). Newton + bagi dua untuk mencari t dari x.
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
  return p => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let t = p;
    for (let i = 0; i < 6; i++) { const e = X(t) - p, d = dX(t); if (Math.abs(e) < 1e-6) return Y(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; t = p;
    for (let i = 0; i < 24; i++) { const e = X(t); if (Math.abs(e - p) < 1e-6) break; if (e < p) lo = t; else hi = t; t = (lo + hi) / 2; }
    return Y(t);
  };
}

// Satu objek mentah -> animasi bersih, atau null bila tidak valid
export function cleanAnim(a) {
  if (!a || typeof a !== "object" || typeof a.id !== "string" || !/^[\w-]{1,32}$/.test(a.id)) return null;
  const d = a.durationMs, b = a.bezier;
  if (typeof d !== "number" || !Number.isFinite(d) || !Array.isArray(b) || b.length !== 4 || !b.every(n => typeof n === "number" && Number.isFinite(n))) return null;
  if (b[0] < 0 || b[0] > 1 || b[2] < 0 || b[2] > 1) return null;   // x di luar 0..1 membuat kurva tidak fungsi waktu
  const name = typeof a.name === "string" && a.name.trim() ? a.name.trim().slice(0, 20) : a.id;
  return { id: a.id, name, durationMs: Math.max(0, Math.min(MAX_MS, d)), bezier: b.slice(), fn: cubicBezier(b[0], b[1], b[2], b[3]) };
}

function build(raw, fb) {
  const list = (raw && Array.isArray(raw.animations) ? raw.animations : []).map(cleanAnim).filter(Boolean);
  const seen = new Set(), anims = list.filter(a => !seen.has(a.id) && seen.add(a.id));
  if (!anims.length) return build(fb, fb);
  const def = anims.find(a => a.id === (raw && raw.default)) ? raw.default : anims[0].id;
  return { default: def, anims };
}

export const ZoomAnims = {
  data: { in: build(FALLBACK.in, FALLBACK.in), out: build(FALLBACK.out, FALLBACK.out) },

  // Dipanggil sekali saat game mulai (app.js); gagal = bawaan
  async load(fetchFn = globalThis.fetch) {
    for (const dir of ["in", "out"]) {
      try {
        const res = await fetchFn(FILES[dir]);
        if (!res.ok) throw new Error("HTTP " + res.status);
        this.data[dir] = build(await res.json(), FALLBACK[dir]);
      } catch (err) {
        console.warn(`[Zoom] ${FILES[dir]} gagal dimuat, memakai animasi bawaan:`, err);
        this.data[dir] = build(FALLBACK[dir], FALLBACK[dir]);
      }
    }
  },

  ids(dir) { return this.data[dir].anims.map(a => a.id); },
  names(dir) { return Object.fromEntries(this.data[dir].anims.map(a => [a.id, a.name])); },
  defaultId(dir) { return this.data[dir].default; },
  // id tak dikenal -> animasi bawaan arah itu
  get(dir, id) {
    const d = this.data[dir];
    return d.anims.find(a => a.id === id) || d.anims.find(a => a.id === d.default) || d.anims[0];
  }
};
