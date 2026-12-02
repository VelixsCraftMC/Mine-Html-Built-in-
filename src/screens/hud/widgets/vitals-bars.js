import { PIXELATED, drawSegs, textWidth } from "../../../features/chat/pixel-text.js";
import { hotbarOff } from "../../../features/cinematic/cinematic-camera.js";
import { assetUrl } from "../../../core/assets/asset-path.js";

const SPR = "assets/gui/sprites/hud/";
const W = 182, H = 21;                 // kanvas bar (px GUI): lebar hotbar, tinggi sampai dasar (= atas hotbar)
const HEART_Y = 4, XP_Y = 14;          // hati/lapar di 17 px di atas hotbar, bar XP 7 px di atas hotbar (susunan Minecraft Java)
const TEXT_Y = 7;                      // sel teks level (dasar angka tepat di tepi atas bar XP)
const LEVEL_COLOR = "#80ff20";
const NAMES = {
  container: "heart/container", containerBlink: "heart/container_blinking", full: "heart/full", half: "heart/half",
  fullBlink: "heart/full_blinking", halfBlink: "heart/half_blinking",
  foodEmpty: "food_empty", foodFull: "food_full", foodHalf: "food_half",
  xpBack: "experience_bar_background", xpFill: "experience_bar_progress"
};

// Bar Survival di atas hotbar seperti HUD Minecraft Java: hati kiri, paha ayam kanan (rata kanan), bar XP + angka level hijau
// di tengah. Dibangun dalam piksel GUI pada satu kanvas lalu diperbesar kelipatan bulat (sama dengan hotbar), digambar ulang
// hanya saat sesuatu berubah. Hanya tampil di mode Survival. Aturan getar/kedip: hati berkedip saat darah berubah, hati bergetar
// bila darah <= 2 hati, paha lapar bergetar saat saturation 0 (minecraft.wiki -> Health, Hunger).
class VitalsBars {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.player = ctx.player;
    const cv = this.cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    cv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;pointer-events:none;z-index:9999;display:none;${PIXELATED}`;
    parent.appendChild(cv);
    this.g = cv.getContext("2d");
    this.g.imageSmoothingEnabled = false;
    this.text = document.createElement("canvas");   // angka level (diberi garis tepi hitam)
    this.img = {};
    for (const k of Object.keys(NAMES)) {
      const im = new Image();
      im.onload = () => { this.sig = null; };
      im.src = assetUrl(`${SPR}${NAMES[k]}.png`);
      this.img[k] = im;
    }
    this.shown = false;
    this.sig = null;
    this.placeKey = null;
  }

  hotbar() {
    const hud = this.ctx && this.ctx.screens ? this.ctx.screens.get("hud") : null;
    return hud ? hud.getControl("hotbar") : null;
  }

  layout() { this.placeKey = null; }

  // Di atas hotbar, tengah horizontal; ukuran mengikuti skala hotbar
  place() {
    const hb = this.hotbar();
    if (!hb || typeof hb.topCss !== "number") return;
    const s = hb.scaleCss || 1, dpr = window.devicePixelRatio || 1;
    const key = `${s}|${hb.topCss}|${hb.centerCss}|${dpr}`;
    if (key === this.placeKey) return;
    this.placeKey = key;
    const st = this.cv.style;
    st.left = Math.round((hb.centerCss - (W * s) / 2) * dpr) / dpr + "px";
    st.top = Math.round((hb.topCss - H * s) * dpr) / dpr + "px";
    st.transform = `scale(${s})`;
  }

  draw(name, x, y) {
    const im = this.img[name];
    if (im.complete && im.naturalWidth) this.g.drawImage(im, x, y);
  }

  paint(v) {
    const g = this.g, rnd = n => Math.floor(Math.random() * n);
    g.clearRect(0, 0, W, H);
    const hp = v.shownHealth, before = v.shownBefore, blink = v.blinking, shake = hp <= 4;
    for (let i = 0; i < 10; i++) {
      const x = i * 8, y = HEART_Y + (shake ? rnd(2) : 0), j = i * 2;
      this.draw(blink ? "containerBlink" : "container", x, y);
      if (blink && j < before) this.draw(j + 1 === before ? "halfBlink" : "fullBlink", x, y);
      if (j < hp) this.draw(j + 1 === hp ? "half" : "full", x, y);
    }
    const hungry = v.saturation <= 0 && v.ticks % (v.food * 3 + 1) === 0;
    for (let i = 0; i < 10; i++) {
      const x = W - 9 - i * 8, y = HEART_Y + (hungry ? rnd(3) - 1 : 0), q = i * 2 + 1;
      this.draw("foodEmpty", x, y);
      if (q < v.food) this.draw("foodFull", x, y);
      else if (q === v.food) this.draw("foodHalf", x, y);
    }
    this.draw("xpBack", 0, XP_Y);
    const fill = Math.min(W, Math.floor(v.xp.progress * 183));
    const xf = this.img.xpFill;
    if (fill > 0 && xf.complete && xf.naturalWidth) g.drawImage(xf, 0, 0, fill, 5, 0, XP_Y, fill, 5);
    if (v.xp.level > 0) this.paintLevel(String(v.xp.level));
  }

  // Angka level hijau dengan garis tepi hitam 1 px (empat arah), seperti Minecraft
  paintLevel(txt) {
    const tw = textWidth(txt), w = tw + 2;
    drawSegs(this.text, [{ text: txt, color: LEVEL_COLOR }], w, 10, 1, img => {
      const d = img.data, on = new Uint8Array(w * 10);
      for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] ? 1 : 0;
      for (let y = 0; y < 10; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (on[i]) continue;
          if ((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < 9 && on[i + w])) d[i * 4 + 3] = 255;
        }
      }
    }, false);
    this.g.drawImage(this.text, Math.floor((W - tw) / 2) - 1, TEXT_Y);
  }

  sync() {
    const on = this.player.survival && !this.player.spectator && !hotbarOff(this.ctx);
    if (on !== this.shown) {
      this.shown = on;
      this.cv.style.display = on ? "block" : "none";
      this.sig = null;
    }
    if (!on) return;
    this.place();
    const v = this.ctx.vitals;
    // Tanda gambar: berubah = gambar ulang. Getar memakai tick game supaya acak berganti 20 kali per detik, bukan tiap frame.
    const wiggle = (v.shownHealth <= 4 || (v.saturation <= 0 && v.ticks % (v.food * 3 + 1) === 0)) ? v.ticks : 0;
    const sig = `${v.version}|${v.shownHealth}|${v.shownBefore}|${v.blinking}|${v.food}|${v.saturation > 0}|${Math.floor(v.xp.progress * 183)}|${v.xp.level}|${wiggle}`;
    if (sig === this.sig) return;
    this.sig = sig;
    this.paint(v);
  }

  dispose() {
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    this.cv = this.g = this.text = this.img = this.ctx = this.player = null;
  }
}

export { VitalsBars };
