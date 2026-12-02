import { PIXELATED } from "../../../features/chat/pixel-text.js";
import { sprite } from "../../pause/menu-sprites.js";

const BAR_W = 16, FULL = 16;       // px tekstur: bilah 16x4 (latar + isi), ikon pedang 16x16
const DROP = 16;                   // bilah/ikon diletakkan 16 px GUI di bawah titik tengah (Gui.renderCrosshair: height/2 - 7 + 16)
const BG = "hud/crosshair_attack_indicator_background", FILL = "hud/crosshair_attack_indicator_progress", FULLS = "hud/crosshair_attack_indicator_full";

// Attack Indicator mode Crosshair (Minecraft wiki): saat serangan belum pulih, bilah kecil di bawah crosshair terisi seiring
// pulihnya cooldown (lebar isi = int(f * 17)). Bila pulih dan crosshair mengarah ke target yang bisa diserang, bilah diganti ikon pedang.
// Kanvas 16x16 diperbesar kelipatan bulat tanpa anti-alias; digambar ulang hanya saat langkahnya berubah.
export class AttackBar {
  constructor(parent) {
    const cv = this.cv = document.createElement("canvas");
    cv.width = cv.height = FULL;
    cv.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:9998;display:none;${PIXELATED}`;
    parent.appendChild(cv);
    const redraw = () => { this.key = ""; };
    this.imgs = [sprite(BG, redraw), sprite(FILL, redraw), sprite(FULLS, redraw)];
    this.key = "";
    this.shown = false;
  }

  // state: null = sembunyi | -1 = ikon pedang penuh | 0..BAR_W+1 = langkah isi bilah
  set(state) {
    if (state === null) { if (this.shown) { this.cv.style.display = "none"; this.shown = false; } return; }
    if (!this.shown) { this.cv.style.display = "block"; this.shown = true; }
    const key = String(state);
    if (key === this.key) return;
    this.key = key;
    const [bg, fill, full] = this.imgs, g = this.cv.getContext("2d");
    g.clearRect(0, 0, FULL, FULL);
    if (state < 0) { if (full.ready) g.drawImage(full.img, 0, 0); return; }
    if (bg.ready) g.drawImage(bg.img, 0, 0);
    const w = Math.min(BAR_W, state);
    if (fill.ready && w > 0) g.drawImage(fill.img, 0, 0, w, 4, 0, 0, w, 4);
  }

  // cx, cy = tengah layar (px perangkat), k = skala GUI, dpr
  place(cx, cy, k, dpr) {
    const s = this.cv.style;
    s.width = s.height = (FULL * k / dpr) + "px";
    s.left = (Math.floor(cx - FULL * k / 2) / dpr) + "px";
    s.top = (Math.floor(cy - 7.5 * k + DROP * k) / dpr) + "px";
  }

  dispose() {
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    this.cv = this.imgs = null;
  }
}
