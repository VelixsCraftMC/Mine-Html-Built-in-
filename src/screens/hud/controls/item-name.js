import { hotbarOff } from "../../../features/cinematic/cinematic-camera.js";
import { BlockTypes } from "../../../features/blocks/block-types.js";
import { drawSegs, textWidth, PIXELATED } from "../../../features/chat/pixel-text.js";

const SHOW_MS = 2000;     // 40 tick (heldItemTooltipFade Minecraft)
const FADE_MS = 500;      // memudar di 10 tick terakhir
const TEXT_H = 10;        // tinggi canvas teks (px GUI): huruf kapital baris 1-7, bayangan di baris 8
const GAP = 13;           // jarak dasar canvas ke atas hotbar (px hotbar): jarak teks-hotbar Minecraft ~15 px tanpa bar nyawa
const SURVIVAL_RAISE = 14; // Survival: nama naik 14 px di atas bar hati/lapar (Gui.renderSelectedItemName: canHurtPlayer)

// Nama blok di atas hotbar (Gui.renderSelectedItemName): muncul saat benda terpilih berganti (ganti slot atau isi slot),
// tampil penuh 1,5 detik lalu memudar 0,5 detik. Pindah ke slot berisi benda yang sama tidak memunculkannya lagi;
// slot kosong menyembunyikannya. Posisi: tengah hotbar, di atasnya (mengikuti skala hotbar).
class ItemName {
  constructor(parent, ctx) {
    this.inv = ctx.inventory;
    this.player = ctx.player;
    this.cv = document.createElement("canvas");
    this.cv.style.cssText = `position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:9999;display:none;${PIXELATED}`;
    parent.appendChild(this.cv);
    this.hb = null;            // diisi layar HUD lewat ctx.screens (hotbar dicari tiap frame)
    this.ctx = ctx;
    this.shown = this.inv.selectedBlock(); // benda awal tidak memunculkan nama (seperti Minecraft saat dunia dimuat)
    this.left = 0;             // sisa waktu tampil (ms)
    this.last = performance.now();
    this.text = null;
    this.placeKey = null;
    this.alpha = -1;
  }

  hotbar() {
    const hud = this.ctx && this.ctx.screens ? this.ctx.screens.get("hud") : null;
    return hud ? hud.getControl("hotbar") : null;
  }

  layout() { this.placeKey = null; }

  setText(text) {
    if (text === this.text) return;
    this.text = text;
    const tw = textWidth(text) + 1; // +1 kolom bayangan
    drawSegs(this.cv, [{ text, color: "white" }], tw, TEXT_H);
    this.w = tw;
    this.placeKey = null;
  }

  place() {
    const hb = this.hotbar();
    if (!hb || typeof hb.topCss !== "number") return;
    const s = hb.scaleCss || 1, dpr = window.devicePixelRatio || 1;
    const raise = this.player.survival ? SURVIVAL_RAISE : 0;
    const key = `${this.w}|${s}|${hb.topCss}|${hb.centerCss}|${dpr}|${raise}`;
    if (key === this.placeKey) return;
    this.placeKey = key;
    const x = Math.round((hb.centerCss - (this.w * s) / 2) * dpr) / dpr;
    const y = Math.round((hb.topCss - (GAP + raise + TEXT_H) * s) * dpr) / dpr;
    const st = this.cv.style;
    st.width = this.w + "px"; st.height = TEXT_H + "px";
    st.left = x + "px"; st.top = y + "px";
    st.transform = `scale(${s})`;
  }

  sync() {
    if (this.player.spectator || hotbarOff(this.ctx)) { // spectator / hotbar disembunyikan (cinematic film): nama benda juga disembunyikan
      if (this.alpha !== 0) { this.alpha = 0; this.cv.style.display = "none"; }
      this.left = 0;
      this.shown = this.inv.selectedBlock();
      return;
    }
    const now = performance.now(), dt = Math.min(100, now - this.last);
    this.last = now;
    const id = this.inv.selectedBlock();
    if (id !== this.shown) {
      this.shown = id;
      const def = id ? BlockTypes.defs[id] : null;
      if (def) { this.setText(def.name || def.id); this.left = SHOW_MS; }
      else this.left = 0;
    } else if (this.left > 0) {
      this.left -= dt;
    }
    const a = this.left <= 0 ? 0 : Math.min(1, this.left / FADE_MS);
    if (a === this.alpha) { if (a > 0) this.place(); return; }
    this.alpha = a;
    this.cv.style.display = a > 0 && this.text ? "block" : "none";
    this.cv.style.opacity = a.toFixed(3);
    if (a > 0) this.place();
  }

  dispose() {
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    this.cv = this.inv = this.ctx = this.player = null;
  }
}

export default {
  id: "item-name",
  type: "custom",
  anchor: "bottom-center",
  size: 1,
  create: (parent, ctx) => new ItemName(parent, ctx)
};
