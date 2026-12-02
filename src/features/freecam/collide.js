import { FreeCamConfig as C } from "./config.js";

// Tabrakan kamera bebas dengan grid blok (kotak kecil C.half); hanya dipakai saat Pass Through Blocks OFF.

// true bila kotak kamera di titik p menumpuk blok padat
export function inside(grid, p) {
  const h = C.half;
  return grid.overlapsBox ? grid.overlapsBox(p[0] - h, p[1] - h, p[2] - h, p[0] + h, p[1] + h, p[2] + h) : false;   // bentuk asli blok (pintu terbuka, chest), bukan sel penuh
}

// Menggeser p sejauh v * dt (dt detik), per sumbu dalam sub-langkah kecil; sumbu yang menumbuk blok dihentikan (v sumbu = 0).
// Tanpa grid, atau kamera sudah di dalam blok (mis. baru dimatikan tembus blok): bebas supaya tidak terjebak.
export function slide(grid, p, v, dt) {
  if (!grid || inside(grid, p)) { p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; return; }
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) * dt / C.stepMax)), k = dt / n;
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      const old = p[a];
      p[a] += v[a] * k;
      if (inside(grid, p)) { p[a] = old; v[a] = 0; }
    }
  }
}
