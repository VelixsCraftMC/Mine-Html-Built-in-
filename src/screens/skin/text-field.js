import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { sprite, drawNineSlice } from "../pause/menu-sprites.js";

const TEXT_H = 10;
const PAD = 4;            // ruang kiri/kanan teks (px GUI)
const TEXT_Y = 5;         // sel teks 10 px di tengah kotak 20 px (sama dengan tombol)
const SEL_COLOR = "#3d5fff";
const STYLE_ID = "skin-field-style";

// Matikan sorotan pilihan bawaan peramban pada <input> transparan ini; sorotan yang tampil buatan sendiri.
function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = "input[data-skin-field]::selection{background:transparent;color:transparent;-webkit-text-fill-color:transparent;}" +
    "input[data-skin-field]::-moz-selection{background:transparent;color:transparent;}";
  document.head.appendChild(st);
}

// Kotak isian teks ala Minecraft (sprite widget/text_field): <input> asli yang transparan mengurus keyboard/IME,
// tampilannya digambar ulang oleh pixel-text supaya setajam teks Minecraft. Tidak fokus otomatis (papan ketik baru muncul saat diketuk).
export class TextField {
  // item: { x, y, w, h } px GUI (x/y boleh diubah saat tata ulang); opts: { maxLength, placeholder, onInput(value), onEnter() }
  constructor(parent, item, opts = {}) {
    this.item = item;
    this.opts = opts;
    this.key = null;
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:absolute;touch-action:manipulation;";
    const cv = this.cv = document.createElement("canvas");
    cv.width = item.w; cv.height = item.h;
    cv.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;${PIXELATED}`;
    this.txt = document.createElement("canvas");
    injectStyle();
    const input = this.input = document.createElement("input");
    input.dataset.skinField = "1";
    input.type = "text";
    input.maxLength = opts.maxLength || 32;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("enterkeyhint", "done");
    input.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box;border:0;outline:0;margin:0;" +
      "padding:0;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:transparent;" +
      "font-size:16px;-webkit-appearance:none;appearance:none;border-radius:0;";
    el.append(cv, input);
    parent.appendChild(el);
    const redraw = () => { this.key = null; };
    sprite("widget/text_field", redraw);
    sprite("widget/text_field_highlighted", redraw);
    this.onInput = () => { this.key = null; if (this.opts.onInput) this.opts.onInput(input.value); };
    this.onKey = e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      input.blur();
      if (this.opts.onEnter) this.opts.onEnter();
    };
    input.addEventListener("input", this.onInput);
    input.addEventListener("keydown", this.onKey);
  }

  get value() { return this.input.value; }

  setValue(v) {
    if (this.input.value === v) return;
    this.input.value = v;
    this.key = null;
  }

  place(ox, oy, k) {
    const s = this.el.style, c = this.cv.style, it = this.item;
    s.left = (ox + it.x * k) + "px";
    s.top = (oy + it.y * k) + "px";
    s.width = (it.w * k) + "px";
    s.height = (it.h * k) + "px";
    c.width = (it.w * k) + "px";
    c.height = (it.h * k) + "px";
  }

  // Gambar ulang hanya bila teks, kursor, pilihan, fokus, atau kedipan berubah
  mirror(now) {
    const inp = this.input;
    if (!inp) return;
    const v = inp.value, a = inp.selectionStart == null ? v.length : inp.selectionStart;
    const e = inp.selectionEnd == null ? a : inp.selectionEnd;
    const focus = document.activeElement === inp, blink = Math.floor(now / 500) % 2 === 0;
    const hint = !v && !focus && this.opts.placeholder;   // kosong dan tidak fokus: tampilkan teks petunjuk abu-abu
    const key = `${v}\u0001${a},${e},${focus},${blink},${hint ? 1 : 0}`;
    if (key === this.key) return;
    this.key = key;
    const w = this.item.w, h = this.item.h, g = this.cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, h);
    const base = sprite(focus ? "widget/text_field_highlighted" : "widget/text_field");
    if (base.ready) drawNineSlice(g, base.img, w, h, 1);
    else { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.fillStyle = focus ? "#fff" : "#a0a0a0"; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h); }

    const iw = w - PAD * 2, cx = textWidth(v.slice(0, e)), sx = Math.max(0, cx - (iw - 2));   // gulir agar kursor selalu terlihat
    if (focus && a !== e) {
      const lo = Math.min(a, e), hi = Math.max(a, e);
      g.fillStyle = SEL_COLOR;
      g.fillRect(PAD + textWidth(v.slice(0, lo)) - sx, TEXT_Y - 1, textWidth(v.slice(lo, hi)), TEXT_H);
    }
    const segs = hint ? [{ text: this.opts.placeholder, color: "#a0a0a0" }] : [{ text: v, color: "white" }];
    if (focus && a === e && blink && e >= v.length) segs.push({ text: "_", color: "white" });   // kursor di ujung = garis bawah
    drawSegs(this.txt, segs, iw, TEXT_H, -sx);
    g.drawImage(this.txt, PAD, TEXT_Y);
    if (focus && a === e && blink && e < v.length) {                                            // kursor di tengah = garis tegak 1 px
      g.fillStyle = "#fff";
      g.fillRect(PAD + cx - sx - 1, TEXT_Y - 1, 1, TEXT_H);
    }
  }

  blur() {
    if (this.input) this.input.blur();
  }

  dispose() {
    const input = this.input;
    if (!input) return;
    input.removeEventListener("input", this.onInput);
    input.removeEventListener("keydown", this.onKey);
    input.blur();
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = this.input = this.cv = this.txt = this.opts = null;
  }
}
