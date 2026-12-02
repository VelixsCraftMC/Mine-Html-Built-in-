import { drawSegs, textWidth, PIXELATED } from "../features/chat/pixel-text.js";
import { sprite, drawNineSlice } from "../screens/pause/menu-sprites.js";

const MAX_LEN = 50;
const SEARCH_W = 115, SEARCH_H = 20;   // ukuran bawaan (px GUI)
const STYLE_ID = "debug-search-style";

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = "input[data-dbg-search]::selection{background:transparent;color:transparent;-webkit-text-fill-color:transparent;}";
  document.head.appendChild(st);
}

// Kolom "Search...": <input> asli (transparan; mengurus keyboard/IME) di atas kotak tekstur text_field, teksnya digambar
// ulang oleh pixel-text supaya setajam teks Minecraft. Tidak fokus otomatis (papan ketik tidak muncul sebelum diketuk).
export class SearchField {
  // opts = { w, h, hint }: ukuran (px GUI) dan teks kosong; bawaan 115 x 20 "Search..."
  constructor(parent, onChange, opts = {}) {
    this.onChange = onChange;
    this.w = opts.w || SEARCH_W; this.h = opts.h || SEARCH_H; this.hint = opts.hint || "Search...";
    injectStyle();
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:absolute;";
    const input = this.input = document.createElement("input");
    input.dataset.dbgSearch = "1";
    input.type = "text";
    input.maxLength = MAX_LEN;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("enterkeyhint", "search");
    input.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box;border:0;outline:0;margin:0;" +
      "padding:0;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:transparent;" +
      "font-size:16px;-webkit-appearance:none;appearance:none;border-radius:0;touch-action:manipulation;";
    const cv = this.cv = document.createElement("canvas");
    cv.width = this.w; cv.height = this.h;
    cv.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;${PIXELATED}`;
    el.append(input, cv);
    parent.appendChild(el);
    this.key = null;
    const redraw = () => { this.key = null; };
    sprite("widget/text_field", redraw);
    sprite("widget/text_field_highlighted", redraw);
    this.onInput = () => this.onChange(input.value);
    this.onKey = e => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } };
    input.addEventListener("input", this.onInput);
    input.addEventListener("keydown", this.onKey);
  }

  get value() { return this.input.value; }

  // x, y = posisi (piksel perangkat), k = piksel perangkat per px GUI
  // w (opsional) = lebar baru px GUI (kolom cari yang melebar mengikuti layar, mis. layar Mods)
  place(x, y, k, w = this.w) {
    if (w !== this.w || this.cv.width !== w) { this.w = w; this.cv.width = w; this.key = null; }
    this.el.style.left = x + "px"; this.el.style.top = y + "px";
    this.el.style.width = this.w * k + "px"; this.el.style.height = this.h * k + "px";
    this.cv.style.width = this.w * k + "px"; this.cv.style.height = this.h * k + "px";
  }

  // Fokus ke kolom (papan ketik fisik); di layar sentuh jangan dipanggil supaya papan ketik virtual tidak muncul sendiri
  focus() { if (this.input) this.input.focus({ preventScroll: true }); }

  // Gambar ulang bila teks/fokus/kursor berubah
  mirror(now) {
    const inp = this.input;
    if (!inp) return;
    const v = inp.value, focus = document.activeElement === inp, blink = Math.floor(now / 500) % 2 === 0;
    const key = `${v}\u0001${focus},${blink}`;
    if (key === this.key) return;
    this.key = key;
    const w = this.w, h = this.h, g = this.cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, h);
    const base = sprite(focus ? "widget/text_field_highlighted" : "widget/text_field");
    if (base.ready) drawNineSlice(g, base.img, w, h, 1);
    else { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); }
    const inner = w - 8, caret = focus && blink ? "_" : "";
    const segs = v || focus ? [{ text: v + caret, color: "white" }] : [{ text: this.hint, color: "gray" }];
    const sx = Math.max(0, textWidth(v + caret) - inner);   // gulir agar ujung teks (kursor) tetap terlihat
    const t = drawSegs(document.createElement("canvas"), segs, inner, 10, -sx);
    g.drawImage(t, 4, Math.floor((h - 10) / 2));
  }

  blur() { if (this.input) this.input.blur(); }

  dispose() {
    this.input.removeEventListener("input", this.onInput);
    this.input.removeEventListener("keydown", this.onKey);
    this.input.blur();
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = this.input = this.cv = this.onChange = null;
  }
}
