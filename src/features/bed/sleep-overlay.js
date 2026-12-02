import { SleepConfig as C } from "./bed-config.js";

// Layar gelap kebiruan saat tidur (Gui.renderSleepOverlay): satu div penuh layar, di bawah HUD (z-index 99, HUD mulai 100) dan di atas dunia.
// Alfa naik sampai 220/255 selama tidur, lalu memudar 10 tick setelah bangun. Dibuat sekali, hanya tampil bila alfa > 0.
export class SleepOverlay {
  constructor() {
    const el = this.el = document.createElement("div");
    const [r, g, b] = C.overlayRgb;
    el.style.cssText = `position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:99;display:none;background:rgb(${r},${g},${b});`;
    document.body.appendChild(el);
    this.alpha = -1;
  }

  // a = 0..1 (1 = gelap penuh, sebelum dikali alfa maksimum)
  set(a) {
    const v = a <= 0 ? 0 : Math.round(Math.min(1, a) * C.overlayMaxAlpha * 1000) / 1000;
    if (v === this.alpha) return;
    this.alpha = v;
    this.el.style.display = v > 0 ? "block" : "none";
    this.el.style.opacity = String(v);
  }

  dispose() {
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = null;
  }
}
