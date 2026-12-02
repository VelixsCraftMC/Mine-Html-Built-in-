import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { SEARCH } from "./panel-layout.js";

const TEXT_H = 10;
const MAX_LEN = 50;
const FIELD_GRAY = 138;   // warna dasar kotak cari (#8a8a8a) di bawah teks; dipakai menghitung sorotan
const STYLE_ID = "search-box-style";

// Matikan sorotan pilihan bawaan peramban (biru) pada <input> transparan ini; sorotan yang tampil adalah buatan sendiri (invert()).
function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = "input[data-search]::selection{background:transparent;color:transparent;-webkit-text-fill-color:transparent;}" +
    "input[data-search]::-moz-selection{background:transparent;color:transparent;}";
  document.head.appendChild(st);
}

// Kolom "Search Items": <input> asli (transparan, mengurus keyboard/IME) di atas kotak tekstur, teksnya digambar ulang
// oleh pixel-text supaya setajam teks Minecraft. Tidak fokus otomatis (papan ketik layar tidak muncul sebelum diketuk).
export class SearchBox {
  constructor(parent, onChange) {
    this.onChange = onChange;
    const el = this.el = document.createElement("div");
    el.dataset.k = "search";
    el.style.cssText = `position:absolute;left:${SEARCH.hitX}px;top:${SEARCH.hitY}px;width:${SEARCH.hitW}px;height:${SEARCH.hitH}px;`;
    const input = this.input = document.createElement("input");
    injectStyle();
    input.dataset.search = "1";
    input.type = "text";
    input.maxLength = MAX_LEN;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("enterkeyhint", "search");
    input.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box;border:0;outline:0;margin:0;" +
      "padding:0;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:transparent;" +
      "font-size:16px;-webkit-appearance:none;appearance:none;border-radius:0;";
    const cv = this.cv = document.createElement("canvas");
    cv.style.cssText = `position:absolute;left:${SEARCH.x - SEARCH.hitX}px;top:${SEARCH.y - 1 - SEARCH.hitY}px;` +
      `width:${SEARCH.w}px;height:${TEXT_H}px;pointer-events:none;${PIXELATED}`;
    el.append(input, cv);
    parent.appendChild(el);
    this.key = null;
    this.marked = false;   // true = seluruh teks sedang ditandai (setelah item diambil), tanpa memunculkan papan ketik
    this.onInput = () => { this.marked = false; this.key = null; this.onChange(input.value); };
    this.onKey = e => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } };
    this.keepMark = () => { if (this.marked) setTimeout(() => this.markAll(), 0); };   // ketuk kotak: tanda tidak hilang, ketikan menggantikannya
    input.addEventListener("input", this.onInput);
    input.addEventListener("focus", this.keepMark);
    input.addEventListener("click", this.keepMark);
    input.addEventListener("keydown", this.onKey);
  }

  get value() { return this.input.value; }

  // Gambar ulang teks dan kursor berkedip bila ada yang berubah
  mirror(now) {
    const inp = this.input;
    if (!inp) return;
    const v = inp.value, a = inp.selectionStart == null ? v.length : inp.selectionStart;
    const e = inp.selectionEnd == null ? a : inp.selectionEnd;
    const focus = document.activeElement === inp, show = focus || this.marked, blink = Math.floor(now / 500) % 2 === 0;
    const key = `${v}\u0001${a},${e},${focus},${blink}`;
    if (key === this.key) return;
    this.key = key;
    const cx = textWidth(v.slice(0, e)), sx = Math.max(0, cx - (SEARCH.w - 6));   // gulir agar kursor selalu terlihat
    const caret = focus && a === e && blink, atEnd = e >= v.length;
    const segs = [{ text: v, color: "white" }];
    if (caret && atEnd) segs.push({ text: "_", color: "white" });                  // kursor di ujung teks = garis bawah
    const lo = Math.min(a, e), sel = show && a !== e ? img => this.invert(img, textWidth(v.slice(0, lo)) - sx, cx - sx) : null;
    const bar = sel || (caret && !atEnd ? img => {                                         // kursor di tengah teks = garis tegak 1 px
      const x = Math.max(0, Math.min(SEARCH.w - 1, cx - sx - 1));
      for (let y = 0; y < TEXT_H - 1; y++) {
        const i = (y * img.width + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] = 255;
      }
    } : null);
    drawSegs(this.cv, segs, SEARCH.w, TEXT_H, -sx, bar);
  }

  // Sorotan teks terpilih ala Minecraft (blok biru, logika OR_REVERSE): tiap piksel = (NOT warna) OR biru murni.
  // Latar kotak (abu-abu) jadi biru muda, teks putih jadi biru tua, bayangan jadi biru pucat.
  invert(img, x0, x1) {
    const d = img.data, w = img.width, from = Math.max(0, x0), to = Math.min(w, x1);
    for (let y = 0; y < img.height; y++) {
      for (let x = from; x < to; x++) {
        const i = (y * w + x) * 4, ink = d[i + 3] > 0;
        d[i] = 255 - (ink ? d[i] : FIELD_GRAY);
        d[i + 1] = 255 - (ink ? d[i + 1] : FIELD_GRAY);
        d[i + 2] = 255; d[i + 3] = 255;
      }
    }
  }

  // Tandai seluruh teks, seperti Minecraft setelah item diambil dari hasil pencarian: ketikan atau hapus langsung
  // menggantikannya, atau dibiarkan saja. Tidak memfokuskan <input>, jadi papan ketik tidak muncul sendiri.
  markAll() {
    const inp = this.input;
    if (!inp || !inp.value) return;
    this.marked = true;
    try { inp.setSelectionRange(0, inp.value.length); } catch (err) { /* tipe input tak mendukung */ }
    this.key = null;
  }

  // Kosongkan teks (dipanggil saat tab pencarian dibuka lagi)
  reset() {
    if (!this.input) return;
    this.input.value = "";
    this.marked = false;
    this.key = null;
  }

  blur() {
    if (this.input) this.input.blur();
  }

  dispose() {
    this.input.removeEventListener("input", this.onInput);
    this.input.removeEventListener("focus", this.keepMark);
    this.input.removeEventListener("click", this.keepMark);
    this.input.removeEventListener("keydown", this.onKey);
    this.input.blur();
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = this.input = this.cv = this.onChange = null;
  }
}
