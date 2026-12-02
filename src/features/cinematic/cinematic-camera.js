import { Viewport } from "../../core/platform/viewport.js";

// Cinematic Camera (seperti Minecraft Java "Cinematic Camera", ditambah black bar film atas + bawah).
//   Penghalusan: saat aktif, kamera memakai penghalus putaran yang jauh lebih lambat (camera.setSmoothing), sehingga geser jari terasa
//   mengalir seperti kamera film. Controls > Cinematic Speed (controls.cinematicSpeed, 0,25..3,0; 1,0 = bawaan): makin besar = kamera makin cepat menyusul.
//   Gaya (Controls > Cinematic Style, controls.cinematicStyle):
//     "vanilla"  hanya penghalus kamera, seperti Minecraft Java (tanpa black bar).
//     "film"     juga black bar atas + bawah (rasio ~2,39:1, 8%..20% tinggi layar) yang meluncur masuk / keluar. Kontrol HUD (tombol atas, d-pad,
//                lompat, dst.) dan hotbar TIDAK bergeser: bar hanya lapisan di bawah HUD, jadi kontrol tetap di tempat bawaannya (tampil di atas bar).
//                Hotbar + bar Survival + nama benda bisa disembunyikan lewat Controls > Cinematic Camera... > Cinematic Hotbar (controls.cinematicHotbar, hotbarOff()).
//   Bar berada di bawah HUD (z-index 99 < root HUD 100, ScreenManager: 100 + 10 x posisi tumpukan) tetapi di atas dunia, tetap tampil saat HUD disembunyikan (F1), dan ikut tergambar di screenshot.
// Dinonaktifkan di Controls (controls.cinematicKey = false): tombol sentuh hilang, tombol keyboard ditelan, dan mode dimatikan.
const SMOOTH_SCALE = 6;      // x SMOOTH_TAU_MS (40 ms) di camera.js = konstanta waktu penghalus ~240 ms pada kecepatan 1,0
const FILM_ASPECT = 2.39;
const BAR_MIN = 0.08, BAR_MAX = 0.2;
const SLIDE_TAU_MS = 90;     // konstanta waktu bar meluncur masuk / keluar

// Tinggi satu bar (px) agar layar tampak berrasio film; dibatasi supaya selalu terlihat tetapi tidak menutup terlalu banyak
export function barHeight(vw, vh) {
  const h = (vh - vw / FILM_ASPECT) / 2;
  return Math.round(Math.max(vh * BAR_MIN, Math.min(vh * BAR_MAX, h)));
}

// true = hotbar (beserta bar Survival dan nama benda) disembunyikan: hanya gaya film saat cinematic aktif dan Cinematic Hotbar = OFF.
// Dipakai widget HUD dengan ctx apa pun (ctx.cinematic boleh tidak ada).
export const hotbarOff = ctx => !!(ctx && ctx.cinematic && ctx.cinematic.hotbarOff());

export class CinematicCamera {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.k = 0;              // 0 = bar tersembunyi .. 1 = bar penuh (meluncur halus)
    this.hh = -1;            // tinggi bar yang sedang terpasang (px)
    this.sm = null;          // penghalus yang terakhir dipasang ke kamera (hindari memasang ulang tiap frame)
    const root = this.root = document.createElement("div");
    root.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:99;display:none;";
    root.style.display = "none";
    const bar = top => { const b = document.createElement("div"); b.style.cssText = `position:absolute;left:0;width:100%;height:0;background:#000;${top ? "top" : "bottom"}:0;`; root.appendChild(b); return b; };
    this.top = bar(true);
    this.bottom = bar(false);
    document.body.appendChild(root);
  }

  enabled() {
    const c = this.ctx && this.ctx.options && this.ctx.options.controls;
    return !c || c.cinematicKey !== false;
  }

  // "vanilla" | "film" (nilai tak dikenal / belum ada = film)
  style() {
    const c = this.ctx && this.ctx.options && this.ctx.options.controls;
    return c && c.cinematicStyle === "vanilla" ? "vanilla" : "film";
  }

  // black bar dipakai: cinematic aktif dan gaya film, atau zoom sedang aktif dengan Controls > Zoom... > Zoom Black Bars ON
  bars() { return this.filmOn() || this.zoomBars(); }

  filmOn() { return this.active && this.style() === "film"; }

  zoomBars() {
    const c = this.ctx && this.ctx.options && this.ctx.options.controls, z = this.ctx && this.ctx.zoom;
    return !!(c && c.zoomBars && z && z.on && !this.ctx.scopeView);   // membidik (Orbital Railgun): tanpa black bar
  }

  hotbarOff() {
    const c = this.ctx && this.ctx.options && this.ctx.options.controls;
    return this.filmOn() && !!c && c.cinematicHotbar === false;   // hanya cinematic film; bar zoom tidak menyembunyikan hotbar
  }

  speed() {
    const c = this.ctx && this.ctx.options && this.ctx.options.controls, s = c && c.cinematicSpeed;
    return s > 0 ? s : 1;
  }

  set(v) {
    this.active = !!v && this.enabled();
    this.refresh();
    return this.active;
  }

  toggle() { return this.set(!this.active); }

  // Pasang penghalus kamera sesuai status + kecepatan (juga dipanggil Controls saat slider kecepatan berubah)
  refresh() {
    const c = this.ctx;
    if (!c || !c.camera) return;
    const sm = this.active ? SMOOTH_SCALE / this.speed() : c.options.cameraSmoothing;
    if (sm !== this.sm) { this.sm = sm; c.camera.setSmoothing(sm); }
  }

  // Tiap frame: bar meluncur (bebas FPS) dan mengikuti ukuran layar
  update(dtMs) {
    if (!this.enabled() && this.active) this.set(false);
    const goal = this.bars() ? 1 : 0;
    if (this.k === goal && this.hh >= 0 && this.hh === barHeight(Viewport.width(), Viewport.height())) return;
    this.k += (goal - this.k) * (1 - Math.exp(-Math.max(dtMs, 0) / SLIDE_TAU_MS));
    if (Math.abs(goal - this.k) < 0.002) this.k = goal;
    const h = this.hh = barHeight(Viewport.width(), Viewport.height()), px = Math.round(h * this.k) + "px";
    this.top.style.height = this.bottom.style.height = px;
    this.root.style.display = this.k > 0 ? "" : "none";
  }

  dispose() {
    this.root.remove();
    this.ctx = null;
  }
}
