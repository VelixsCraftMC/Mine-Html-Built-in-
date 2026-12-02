import { drawSegs, textWidth, PIXELATED } from "../chat/pixel-text.js";
import { renderPreview } from "./preview-render.js";
import { toImageData } from "./skin-image.js";

const START_YAW = 20;        // sudut awal (derajat): sedikit menyerong supaya terlihat 3D
const DRAG_DEG_PER_PX = 0.8; // geser jari/mouse = putar karakter
const LABEL_H = 10;
const LABEL_PAD = 3;
const LABEL_SCALE = 4;       // pembesaran tiap piksel GUI di kanvas label (kelipatan bulat, tepi huruf tetap tajam)

// Kotak pratinjau karakter: gambar 3D (preview-render.js, tanpa WebGL) + nama di atas kepala seperti nametag.
// Geser di kotak untuk memutar. Penggambaran ditunda ke update() supaya banyak perubahan dalam satu frame hanya menggambar sekali.
// opts.bare = true: hanya karakter (doll di menu jeda): tanpa kotak latar, tanpa nama, tidak bisa digeser. opts.yaw = sudut awal.
export class SkinPreview {
  constructor(parent, profile, opts = {}) {
    this.profile = profile;
    this.bare = !!opts.bare;
    this.yaw = opts.yaw === undefined ? START_YAW : opts.yaw;
    this.dirty = true;
    this.out = null;
    this.skinKey = null; this.skinData = null;
    this.capeKey = null; this.capeData = null;
    this.drag = null;

    const box = this.box = document.createElement("div");
    box.style.cssText = this.bare ? "position:absolute;pointer-events:none;" :
      "position:absolute;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;" +
      "background:rgba(8,8,8,0.55);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.28);-webkit-tap-highlight-color:transparent;";
    const cv = this.cv = document.createElement("canvas");
    cv.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;${PIXELATED}`;
    const label = this.label = document.createElement("canvas");
    label.style.cssText = `position:absolute;pointer-events:none;${PIXELATED}`;
    box.append(cv);
    if (!this.bare) box.append(label);
    parent.appendChild(box);
    this.g = cv.getContext("2d");
    this.name = null;
    this.k = 1;
    this.makeLabel();

    this.onDown = e => {
      if (e.button > 0) return;
      e.preventDefault();
      this.drag = { id: e.pointerId, x: e.clientX };
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
      box.style.cursor = "grabbing";
    };
    this.onMove = e => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.yaw += (e.clientX - this.drag.x) * DRAG_DEG_PER_PX;
      this.drag.x = e.clientX;
      this.dirty = true;
    };
    this.onUp = e => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag = null;
      box.style.cursor = "grab";
    };
    if (this.bare) return;
    box.addEventListener("pointerdown", this.onDown);
    box.addEventListener("pointermove", this.onMove);
    box.addEventListener("pointerup", this.onUp);
    box.addEventListener("pointercancel", this.onUp);
  }

  mark() {
    this.dirty = true;
    this.makeLabel();
  }

  // Nama di atas kepala: teks putih di atas latar hitam transparan, sama dengan nametag di dunia
  makeLabel() {
    if (this.bare) return;
    const name = this.profile.name;
    if (name === this.name) return;
    this.name = name;
    const glyphs = document.createElement("canvas"), tw = textWidth(name) + 1, c = this.label, g = c.getContext("2d");
    drawSegs(glyphs, [{ text: name, color: "white" }], tw, LABEL_H);
    c.width = (tw + LABEL_PAD * 2) * LABEL_SCALE;
    c.height = LABEL_H * LABEL_SCALE;
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    g.drawImage(glyphs, LABEL_PAD * LABEL_SCALE, 0, tw * LABEL_SCALE, LABEL_H * LABEL_SCALE);
    this.placeLabel();
  }

  placeLabel() {
    if (this.bare) return;
    const c = this.label, k = this.k, wGui = c.width / LABEL_SCALE, hGui = c.height / LABEL_SCALE;
    c.style.width = (wGui * k) + "px";
    c.style.height = (hGui * k) + "px";
    c.style.left = Math.round((this.w - wGui * k) / 2) + "px";
    c.style.top = (3 * k) + "px";
  }

  // x, y, w, h = piksel perangkat; k = piksel perangkat per px GUI
  place(x, y, w, h, k) {
    const s = this.box.style;
    s.left = x + "px"; s.top = y + "px"; s.width = w + "px"; s.height = h + "px";
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.cv.width = w; this.cv.height = h;
      this.cv.style.width = w + "px"; this.cv.style.height = h + "px";
      this.out = null;
    }
    this.k = k;
    this.placeLabel();
    this.dirty = true;
  }

  update() {
    if (this.dirty) this.render();
  }

  render() {
    const p = this.profile, skin = p.skinSource;
    if (!skin || !this.w) return;   // skin bawaan belum selesai dimuat: tetap kotor, coba lagi frame berikutnya
    this.dirty = false;
    if (skin !== this.skinKey) { this.skinData = toImageData(skin); this.skinKey = skin; }
    const cape = p.capeVisible ? p.capeSource : null;
    if (cape !== this.capeKey) { this.capeData = cape ? toImageData(cape) : null; this.capeKey = cape; }
    if (!this.out) this.out = new ImageData(this.w, this.h);
    renderPreview(this.out, this.skinData, this.capeData, { slim: p.slim, yaw: this.yaw, parts: p.parts });
    this.g.putImageData(this.out, 0, 0);
  }

  dispose() {
    const b = this.box;
    if (!b) return;
    if (!this.bare) b.removeEventListener("pointerdown", this.onDown);
    b.removeEventListener("pointermove", this.onMove);
    b.removeEventListener("pointerup", this.onUp);
    b.removeEventListener("pointercancel", this.onUp);
    if (b.parentNode) b.parentNode.removeChild(b);
    this.box = this.cv = this.label = this.g = this.out = this.skinData = this.capeData = this.profile = null;
  }
}
