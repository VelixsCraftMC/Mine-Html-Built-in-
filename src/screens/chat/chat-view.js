import { LINE_H, guiScale, fadeAlpha } from "../../features/chat/chat-config.js";
import { wrapParts, makeMeasure } from "../../features/chat/chat-wrap.js";
import { drawSegs, PIXELATED } from "../../features/chat/pixel-text.js";

const PAD = 2;          // jarak teks ke tepi latar baris (px GUI)
const LEFT = 2;         // jarak kotak ke tepi kiri layar (px GUI), sama di HUD dan screen chat
const Z = 10001;        // di atas semua kontrol HUD (z-index 9998-9999) supaya teks tetap terbaca

// Kotak riwayat chat ala Minecraft Java: tiap baris punya latar hitam transparan, teks putih dengan bayangan.
// Tertutup (focused=false): hanya pesan baru, memudar setelah visibleSeconds. Terbuka (focused=true): riwayat penuh
// yang bisa digulir. Dipakai oleh HUD (chat-feed) dan screen chat, dengan tata letak yang sama persis:
// mulai dari tepi kiri (LEFT), melebar sampai tepi kanan layar, dasar kotak = bottomCss dari dasar layar.
//
// Seluruh isi dibangun dalam PIKSEL PERANGKAT bulat (1 px GUI = k piksel perangkat) di dalam wadah yang diperkecil
// scale(1/dpr), sehingga tidak ada ukuran/posisi CSS pecahan yang membuat teks buram. Teks digambar oleh pixel-text.js.
export class ChatView {
  constructor(parent, ctx, focused) {
    this.ctx = ctx;
    this.log = ctx.chat;
    this.opt = ctx.options.chat;
    this.focused = !!focused;
    this.measure = makeMeasure();
    this.lines = [];        // semua baris hasil pecah: { born, segs }
    this.shown = [];        // baris yang sedang digambar: { el, born, alpha }
    this.version = -1;
    this.first = -1; this.last = -1;
    this.scroll = 0;        // jumlah baris tergulir ke atas (hanya saat terbuka)
    this.dpr = window.devicePixelRatio || 1;
    this.k = 1;             // piksel perangkat per px GUI (bulat)
    this.px = 1;            // piksel CSS per px GUI (= k / dpr), dipakai pemanggil untuk menghitung geseran
    this.wGui = 320;        // lebar teks (px GUI)
    this.boxW = 0;          // lebar kotak (piksel perangkat)
    this.left = 0;          // geser kiri (piksel perangkat)
    this.bottom = 0;        // jarak dasar kotak ke dasar layar (piksel perangkat)
    this.fit = Infinity;    // baris maksimum yang muat di layar yang terlihat (saat terbuka)
    this.dirty = true;

    const el = this.el = document.createElement("div");
    el.style.cssText = `position:fixed;left:0;bottom:0;transform-origin:0 100%;pointer-events:none;z-index:${Z};` +
      "white-space:pre;display:none;";
    parent.appendChild(el);
    this.bar = document.createElement("div");
    this.bar.style.cssText = "position:absolute;right:0;background:#ffffffaa;display:none;";
  }

  setFocused(v) {
    this.focused = !!v;
    this.dirty = true;
  }

  // bottomCss = jarak dasar kotak ke dasar layar (CSS px): HUD = di atas hotbar, screen chat = di atas kolom input
  // availCss  = tinggi layar yang terlihat di atas dasar kotak (papan ketik memotongnya); baris dibatasi agar muat
  layout(w, h, bottomCss = 0, availCss = Infinity) {
    const dpr = this.dpr = window.devicePixelRatio || 1;
    const k = this.k = guiScale(w, h, dpr, this.opt.scale, this.ctx.options.guiScale);
    this.px = k / dpr;
    this.left = LEFT * k;
    const full = Math.max(64 * k, Math.round(w * dpr) - this.left); // sampai tepi kanan layar
    const want = Math.round(this.opt.width);                        // opsi chat.width (px GUI); 0 = penuh
    this.boxW = want > 0 ? Math.min(full, Math.max(64 * k, want * k)) : full;
    const wGui = Math.max(60, Math.floor(this.boxW / k) - PAD * 2);
    if (wGui !== this.wGui) this.version = -1; // lebar berubah: pecah ulang baris
    this.wGui = wGui;
    this.bottom = Math.round(bottomCss * dpr);
    this.fit = this.focused ? Math.max(1, Math.floor((Math.round(availCss * dpr) - 2 * k) / (LINE_H * k))) : Infinity;
    this.dirty = true;
    this.place();
  }

  place() {
    const s = this.el.style;
    s.width = this.boxW + "px";
    s.transform = `scale(${1 / this.dpr}) translate(${this.left}px,${-this.bottom}px)`;
  }

  // Geser riwayat (dalam baris). Positif = ke pesan lama.
  scrollBy(lines) {
    if (!this.focused) return;
    this.scroll += lines;
    this.dirty = true;
  }

  maxLines() {
    const hGui = Math.round(this.focused ? this.opt.heightFocused : this.opt.heightUnfocused); // tinggi dalam px GUI
    const n = hGui > 0 ? Math.floor(hGui / LINE_H) : Math.round(this.focused ? this.opt.linesFocused : this.opt.linesUnfocused);
    return Math.max(1, Math.min(n, this.fit));
  }

  rebuildLines() {
    const prev = this.lines.length, msgs = this.log.messages, out = [];
    for (let i = 0; i < msgs.length; i++) {
      const wrapped = wrapParts(this.log.displayParts(msgs[i]), this.wGui, this.measure, this.opt.wrapIndent);
      for (let j = 0; j < wrapped.length; j++) out.push({ born: msgs[i].born, segs: wrapped[j], suggest: msgs[i].suggest });
    }
    if (this.focused && this.scroll > 0 && out.length > prev) this.scroll += out.length - prev; // posisi gulir tetap
    this.lines = out;
    this.version = this.log.version;
    this.dirty = true;
  }

  tick(now) {
    if (this.version !== this.log.version) this.rebuildLines();
    const lines = this.lines, n = lines.length, max = this.maxLines();
    let first, last;
    if (this.focused) {
      this.scroll = Math.min(Math.max(0, n - max), Math.max(0, Math.round(this.scroll)));
      last = n - this.scroll;
      first = Math.max(0, last - max);
    } else {
      const vis = this.opt.visibleSeconds * 1000;
      last = first = n;
      while (first > 0 && last - first < max && fadeAlpha(now - lines[first - 1].born, vis) > 0.004) first--;
    }
    if (this.dirty || first !== this.first || last !== this.last) this.build(first, last);
    if (!this.focused) {
      const vis = this.opt.visibleSeconds * 1000;
      for (let i = 0; i < this.shown.length; i++) {
        const sh = this.shown[i], a = fadeAlpha(now - sh.born, vis);
        if (Math.abs(a - sh.alpha) > 0.01) { sh.alpha = a; sh.el.style.opacity = a.toFixed(2); }
      }
    }
  }

  build(first, last) {
    this.first = first; this.last = last; this.dirty = false;
    const el = this.el, k = this.k, lh = LINE_H * k;
    el.textContent = "";
    this.shown = [];
    const enabled = this.opt.enabled || this.focused;
    el.style.display = enabled && last > first ? "block" : "none";
    const bg = `rgba(0,0,0,${this.opt.opacity})`;
    for (let i = first; i < last; i++) {
      const ln = this.lines[i];
      const d = document.createElement("div");
      d.style.cssText = `box-sizing:border-box;height:${lh}px;padding:0 ${PAD * k}px;background:${bg};`;
      if (this.focused && ln.suggest) { // baris yang bisa diklik (mis. <--[HERE]): menerima sentuh/klik, isinya diambil layar chat
        d.dataset.suggest = ln.suggest;
        d.style.pointerEvents = "auto";
        d.style.cursor = "pointer";
      }
      const cv = document.createElement("canvas");
      drawSegs(cv, ln.segs, this.wGui, LINE_H);
      cv.style.cssText = `display:block;width:${this.wGui * k}px;height:${lh}px;${PIXELATED}`;
      d.appendChild(cv);
      el.appendChild(d);
      this.shown.push({ el: d, born: ln.born, alpha: 1 });
    }
    const total = this.lines.length, max = this.maxLines();
    if (this.focused && total > max && last > first) { // penunjuk gulir di tepi kanan
      const hTot = (last - first) * lh, hBar = Math.max(lh, Math.round(hTot * max / total));
      const b = this.bar.style;
      b.display = "block"; b.width = k * 2 + "px"; b.height = hBar + "px";
      b.top = Math.round((hTot - hBar) * (1 - this.scroll / (total - max))) + "px";
      el.appendChild(this.bar);
    }
  }

  dispose() {
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = null; this.bar = null; this.lines = []; this.shown = []; this.log = null; this.opt = null;
  }
}
