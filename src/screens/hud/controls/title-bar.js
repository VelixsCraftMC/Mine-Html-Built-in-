import { drawSegs, textWidth, PIXELATED } from "../../../features/chat/pixel-text.js";

const TEXT_H = 10;   // tinggi canvas teks (px GUI): huruf kapital baris 1-7, bayangan di baris 8
const GAP = 37;      // jarak dasar canvas ke atas hotbar (px hotbar): teks overlay Java di y = tinggi layar - 68, hotbar mulai di - 22
const MARGIN = 8;    // sisa lebar layar (px CSS) agar teks panjang tidak terpotong: skalanya dikecilkan bila perlu

// Title bar di atas hotbar (ctx.titlebar): teks tengah layar, memudar di akhir. Tampil juga saat HUD lain disembunyikan oleh layar chat.
class TitleBarControl {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.bar = ctx.titlebar;
    this.cv = document.createElement("canvas");
    this.cv.style.cssText = `position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:9999;display:none;${PIXELATED}`;
    parent.appendChild(this.cv);
    this.ver = -1;
    this.w = 0;
    this.alpha = -1;
    this.placeKey = null;
  }

  hotbar() {
    const hud = this.ctx && this.ctx.screens ? this.ctx.screens.get("hud") : null;
    return hud ? hud.getControl("hotbar") : null;
  }

  layout() { this.placeKey = null; }

  setText() {
    this.ver = this.bar.version;
    this.w = textWidth(this.bar.text) + 1;   // +1 kolom bayangan
    drawSegs(this.cv, [{ text: this.bar.text, color: this.bar.color }], this.w, TEXT_H);
    this.placeKey = null;
  }

  place() {
    const hb = this.hotbar();
    const dpr = window.devicePixelRatio || 1;
    let s = hb && hb.scaleCss ? hb.scaleCss : 2, cx = window.innerWidth / 2, top = window.innerHeight - 22 * s;
    if (hb && typeof hb.topCss === "number") { top = hb.topCss; cx = hb.centerCss; }
    s = Math.min(s, (window.innerWidth - MARGIN) / this.w);
    const key = `${this.w}|${s}|${top}|${cx}|${dpr}`;
    if (key === this.placeKey) return;
    this.placeKey = key;
    const x = Math.round((cx - (this.w * s) / 2) * dpr) / dpr, y = Math.round((top - (GAP + TEXT_H) * s) * dpr) / dpr;
    const st = this.cv.style;
    st.width = this.w + "px"; st.height = TEXT_H + "px";
    st.left = x + "px"; st.top = y + "px";
    st.transform = `scale(${s})`;
  }

  sync() {
    const bar = this.bar;
    if (bar.version !== this.ver) this.setText();
    const a = bar.alpha;
    if (a === this.alpha) { if (a > 0) this.place(); return; }
    this.alpha = a;
    this.cv.style.display = a > 0 ? "block" : "none";
    this.cv.style.opacity = a.toFixed(3);
    if (a > 0) this.place();
  }

  dispose() {
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    this.cv = this.bar = this.ctx = null;
  }
}

export default {
  id: "title-bar",
  type: "custom",
  anchor: "bottom-center",
  size: 1,
  create: (parent, ctx) => new TitleBarControl(parent, ctx)
};
