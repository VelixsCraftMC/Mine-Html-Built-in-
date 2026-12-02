import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { sprite, drawNineSlice } from "./menu-sprites.js";
import { BTN_H } from "./menu-layout.js";

const ENABLED_COLOR = "#ffffff";
const DISABLED_COLOR = "#a0a0a0";   // warna teks tombol disabled (Minecraft)
const TEXT_Y = 5;                   // sel teks 10 px: huruf kapital mulai baris 1, jadi tinggi huruf pas di tengah tombol 20 px

// Satu tombol menu: kanvas w x 20 px GUI (1 piksel kanvas = 1 px GUI) yang diperbesar kelipatan bulat tanpa anti-alias.
// Aktif: normal -> highlight saat ditekan/disorot. Disabled: tekstur disabled, teks abu-abu, tidak merespons.
export class MenuButton {
  constructor(parent, item, enabled, onClick) {
    this.item = item;
    this.enabled = enabled;
    this.onClick = onClick;
    this.hover = false;
    this.down = false;
    this.selected = false;   // tombol pilihan (mis. Wide/Slim): tetap tampil sorot selama terpilih
    this.h = BTN_H;

    const el = this.el = document.createElement("div");
    el.style.cssText = "position:absolute;touch-action:none;user-select:none;-webkit-user-select:none;" +
      "-webkit-tap-highlight-color:transparent;";
    const cv = this.cv = document.createElement("canvas");
    cv.width = item.w; cv.height = this.h;
    cv.style.cssText = `display:block;${PIXELATED}`;
    el.appendChild(cv);
    parent.appendChild(el);

    this.text = null;   // kanvas teks (dibuat ulang hanya saat status aktif berubah)
    this.tw = 0;
    if (item.label) {
      this.tw = textWidth(item.label);
      this.makeText();
    }
    const redraw = () => this.draw();
    sprite("widget/button", redraw);
    sprite("widget/button_disabled", redraw);
    sprite("widget/button_highlighted", redraw);
    if (item.icon) this.icon = sprite(item.icon, redraw);

    if (enabled) this.bind();
    this.draw();
  }

  makeText() {
    this.text = drawSegs(document.createElement("canvas"), [{ text: this.item.label, color: this.enabled ? ENABLED_COLOR : DISABLED_COLOR }], this.tw + 1, 10);
  }

  // Tombol pilihan: tampil sorot selama terpilih
  setSelected(v) {
    v = !!v;
    if (v === this.selected || !this.el) return;
    this.selected = v;
    this.draw();
  }

  // Ganti teks tombol saat berjalan (mis. "Remove Cape" <-> "Restore Cape")
  setLabel(label) {
    if (!this.el || label === this.item.label) return;
    this.item = Object.assign({}, this.item, { label });
    this.tw = textWidth(label);
    this.makeText();
    this.draw();
  }

  // Mengaktifkan/menonaktifkan saat berjalan (mis. tombol death screen baru aktif setelah 1 detik).
  // Tombol tanpa aksi (onClick null) tidak pernah bisa aktif.
  setEnabled(v) {
    v = !!v && !!this.onClick;
    if (v === this.enabled || !this.el) return;
    if (this.enabled) { this.unbind(); this.down = false; this.hover = false; }
    this.enabled = v;
    if (v) this.bind();
    if (this.item.label) this.makeText();
    this.draw();
  }

  bind() {
    const el = this.el;
    this.onDown = e => {
      if (e.button > 0) return;
      e.preventDefault();
      this.down = true;
      this.draw();
    };
    this.onUp = e => {
      if (!this.down) return;
      this.down = false;
      this.draw();
      const r = this.el.getBoundingClientRect();   // lepas jari di luar tombol = batal
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside && this.onClick) this.onClick();
    };
    this.onCancel = () => {
      if (!this.down) return;
      this.down = false;
      this.draw();
    };
    this.onEnter = e => { if (e.pointerType === "mouse") { this.hover = true; this.draw(); } };
    this.onLeave = e => { if (e.pointerType === "mouse") { this.hover = false; this.draw(); } };
    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onCancel);
    el.addEventListener("pointerenter", this.onEnter);
    el.addEventListener("pointerleave", this.onLeave);
  }

  unbind() {
    const el = this.el;
    el.removeEventListener("pointerdown", this.onDown);
    el.removeEventListener("pointerup", this.onUp);
    el.removeEventListener("pointercancel", this.onCancel);
    el.removeEventListener("pointerenter", this.onEnter);
    el.removeEventListener("pointerleave", this.onLeave);
  }

  draw() {
    if (!this.cv) return;
    const w = this.item.w, h = this.h, g = this.cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, h);
    const name = !this.enabled ? "widget/button_disabled" : (this.selected || this.down || this.hover ? "widget/button_highlighted" : "widget/button");
    const base = sprite(name);
    if (base.ready) drawNineSlice(g, base.img, w, h);
    else { g.fillStyle = "#6f6f6f"; g.fillRect(0, 0, w, h); }
    if (this.text) g.drawImage(this.text, Math.floor((w - this.tw) / 2), TEXT_Y);
    if (this.icon && this.icon.ready) {
      const im = this.icon.img;
      g.drawImage(im, Math.floor((w - im.width) / 2), Math.floor((h - im.height) / 2));
    }
  }

  // ox/oy = pojok kiri-atas menu (piksel perangkat), k = piksel perangkat per px GUI (bulat)
  place(ox, oy, k) {
    const s = this.el.style, c = this.cv.style;
    s.left = (ox + this.item.x * k) + "px";
    s.top = (oy + this.item.y * k) + "px";
    c.width = (this.item.w * k) + "px";
    c.height = (this.h * k) + "px";
  }

  dispose() {
    const el = this.el;
    if (el && this.enabled) this.unbind();
    if (el && el.parentNode) el.parentNode.removeChild(el);
    this.el = null; this.cv = null; this.text = null; this.icon = null; this.onClick = null;
  }
}
