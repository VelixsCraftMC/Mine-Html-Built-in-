import { Screen } from "../../core/screen/screen.js";
import { Viewport } from "../../core/platform/viewport.js";
import { LINE_H, FONT_PX, GHOST_COLOR, SUGGEST_ROW_H, SUGGEST_ROWS, guiScale } from "../../features/chat/chat-config.js";
import { submitChat } from "../../features/chat/chat-commands.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { suggestFor, inspectInput, applyCompletion } from "../../command/suggest.js";
import { ChatView } from "./chat-view.js";
import { SuggestBox } from "./suggest-box.js";

const BAR_H = 12;        // tinggi kolom input (px GUI, sama dengan Minecraft)
const GAP = 4;           // jarak riwayat ke kolom input (px GUI), sama dengan jarak riwayat HUD ke hotbar
const TAP_SLOP = 12;     // geseran jari (px) di bawah ini dianggap ketukan
const SEND_W = 40;       // lebar tombol Kirim (px GUI)
const TEXT_H = 10;       // tinggi canvas teks (px GUI): baris 0-9, huruf kapital mulai baris 1

// Layar chat terbuka: riwayat penuh (geser untuk menggulir) + kolom input di dasar layar, di atas keyboard.
// Enter / tombol Kirim = kirim lalu tutup; ketuk di luar kolom input atau Esc = tutup. Dunia tetap berjalan.
// params: { text } = isi awal kolom (mis. "/" saat dibuka dengan tombol garis miring).
const vv_top = vv => (vv ? vv.offsetTop : 0);

export class ChatScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    this.root.style.pointerEvents = "auto";
    this.root.style.touchAction = "none";
    this.view = new ChatView(this.root, ctx, true);
    this.sg = new SuggestBox(this.root);
    this.sg.onScroll = off => {   // gulir (roda / geser jari): pilihan ikut ke baris yang terlihat supaya Tab memilih yang tampak
      if (this.sgSel < off) this.sgSel = off;
      else if (this.sgSel > off + SUGGEST_ROWS - 1) this.sgSel = off + SUGGEST_ROWS - 1;
      this.mkey = null;
      this.drawSuggest();
    };
    this.sgList = []; this.sgSel = 0; this.sgStart = 0; // saran command: daftar, terpilih, awal kata
    this.hl = { text: "", segs: null }; // penyorot warna teks kolom input (hasil inspectInput)
    this.tip = null;                    // tooltip error/pemakaian: { text, at } bila tidak ada daftar saran
    this.barBottom = 0;
    this.extraGui = 0;                  // ruang tambahan di atas kolom input (px GUI), diisi subkelas (mis. tombol Leave Bed di layar sleep)

    // Kolom input dibangun dalam piksel perangkat bulat di wadah scale(1/dpr), sama seperti ChatView (lihat chat-view.js).
    // Teks asli <input> disembunyikan (transparan) tetapi tetap mengurus kursor, seleksi, IME, dan papan ketik;
    // tampilannya digambar ulang oleh pixel-text di canvas this.txt supaya setajam riwayat chat.
    this.bar = document.createElement("div");
    this.bar.style.cssText = "position:fixed;left:0;bottom:0;transform-origin:0 100%;display:flex;align-items:stretch;" +
      "box-sizing:border-box;pointer-events:auto;z-index:9991;";
    this.input = document.createElement("input");
    this.input.type = "text";
    this.input.maxLength = Math.round(ctx.options.chat.maxLength);
    this.input.autocomplete = "off";
    this.input.spellcheck = false;
    this.input.setAttribute("autocapitalize", "off");
    this.input.setAttribute("autocorrect", "off");
    this.input.setAttribute("enterkeyhint", "send");
    this.input.style.cssText = "flex:1;min-width:0;box-sizing:border-box;border:0;outline:0;margin:0;color:#fff;" +
      "-webkit-text-fill-color:#fff;caret-color:transparent;font-family:Mojangles,monospace;font-kerning:none;" +
      "-webkit-appearance:none;appearance:none;border-radius:0;";
    this.send = document.createElement("div");
    this.send.style.cssText = "position:relative;box-sizing:border-box;flex:none;user-select:none;-webkit-user-select:none;";
    this.sendCv = document.createElement("canvas");
    this.send.appendChild(this.sendCv);
    this.txt = document.createElement("canvas");
    this.txt.style.cssText = `position:absolute;pointer-events:none;${PIXELATED}`;
    this.bar.append(this.input, this.send, this.txt);
    this.root.appendChild(this.bar);
    this.k = 1;        // piksel perangkat per px GUI
    this.inGui = 8;    // lebar area teks kolom input (px GUI)
    this.mkey = null;  // keadaan terakhir yang digambar di this.txt

    this.vv = window.visualViewport || null;
    this.touch = null; // { id, y, startY, moved }
    this.carry = 0;    // sisa geseran piksel yang belum jadi satu baris
    this.bind();
  }

  bind() {
    this.onKey = e => {
      if (e.key === "Enter") { e.preventDefault(); this.submit(); }
      else if (e.key === "Escape") { e.preventDefault(); this.close(); }
      else if (e.key === "Tab") { e.preventDefault(); this.applySuggest(this.sgSel); }
      else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && this.sgList.length) {
        e.preventDefault();
        const n = this.sgList.length;
        this.sgSel = (this.sgSel + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        this.mkey = null;
        this.drawSuggest();
      }
    };
    this.onInput = () => this.refreshSuggest(true);
    this.onKeyUp = e => { if (/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) this.refreshSuggest(true); };
    this.onVV = () => this.place();
    this.onDown = e => {
      if (e.target === this.input || this.ignoresTouch(e.target)) return; // biarkan kolom input (dan kontrol tambahan subkelas) menerima fokus dan kursor
      e.preventDefault();
      if (this.touch) return;
      const t = e.changedTouches[0];
      this.touch = { id: t.identifier, y: t.clientY, startY: t.clientY, moved: false, onSend: this.send.contains(e.target),
        sg: (row => (row ? Number(row.dataset.sg) : -1))(e.target.closest && e.target.closest("[data-sg]")),
        inBox: this.sg.el.contains(e.target),
        cmd: (row => (row ? row.dataset.suggest : null))(e.target.closest && e.target.closest("[data-suggest]")) };
      this.carry = 0;
    };
    this.onMove = e => {
      const st = this.touch;
      if (!st) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== st.id) continue;
        e.preventDefault();
        if (Math.abs(t.clientY - st.startY) > TAP_SLOP) st.moved = true;
        this.carry += t.clientY - st.y;
        st.y = t.clientY;
        if (st.inBox) { // geser di kotak saran: gulir kaku satu saran per tinggi baris; jari ke atas = saran berikutnya
          const rowPx = SUGGEST_ROW_H * this.k / (window.devicePixelRatio || 1), n = Math.trunc(this.carry / rowPx);
          if (n !== 0) { this.sg.scrollBy(-n); this.carry -= n * rowPx; }
          continue;
        }
        const step = LINE_H * this.view.px, lines = Math.trunc(this.carry / step); // jari turun = tampilkan pesan lebih lama
        if (lines !== 0) { this.view.scrollBy(lines); this.carry -= lines * step; }
      }
    };
    this.onUp = e => {
      const st = this.touch;
      if (!st) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier !== st.id) continue;
        this.touch = null;
        if (st.moved) return;
        if (st.sg >= 0) { this.applySuggest(st.sg); return; } // ketukan pada saran
        if (st.cmd) { this.fillInput(st.cmd); return; }          // ketukan pada <--[HERE]: perbaiki command
        if (st.onSend) this.submit(); // ketukan di tombol Kirim
        else this.outsideTap();       // ketukan di luar kolom input
      }
    };
    this.input.addEventListener("keydown", this.onKey);
    this.input.addEventListener("input", this.onInput);
    this.input.addEventListener("keyup", this.onKeyUp);
    this.onClick = e => { // mouse (desktop): klik saran command/enum, atau baris pesan yang bisa diklik
      const t = e.target, sg = t.closest && t.closest("[data-sg]");
      if (sg) { this.applySuggest(Number(sg.dataset.sg)); return; }
      const row = t.closest && t.closest("[data-suggest]");
      if (row) this.fillInput(row.dataset.suggest);
    };
    this.onMouseDown = e => { if (this.sg && this.sg.el.contains(e.target)) e.preventDefault(); };   // klik saran tidak boleh mencuri fokus kolom input
    this.root.addEventListener("click", this.onClick);
    this.root.addEventListener("mousedown", this.onMouseDown);
    this.root.addEventListener("touchstart", this.onDown, { passive: false });
    this.root.addEventListener("touchmove", this.onMove, { passive: false });
    this.root.addEventListener("touchend", this.onUp, { passive: true });
    this.root.addEventListener("touchcancel", () => { this.touch = null; }, { passive: true });
    if (this.vv) {
      this.vv.addEventListener("resize", this.onVV);
      this.vv.addEventListener("scroll", this.onVV);
    }
  }

  onShow(params) {
    if (params && typeof params.text === "string") this.input.value = params.text;
    this.input.focus({ preventScroll: true });
    const n = this.input.value.length;
    try { this.input.setSelectionRange(n, n); } catch (err) { /* tipe input tanpa seleksi */ }
    this.refreshSuggest(true);
  }

  onResize() {
    this.place();
  }

  // Letakkan kolom input di dasar layar yang terlihat (di atas keyboard virtual) dan riwayat di atasnya
  place() {
    if (!this.root) return;
    const w = Viewport.width(), h = Viewport.height(), vv = this.vv; // skala UI tetap walau papan ketik muncul
    const realH = window.innerHeight; // tinggi layout saat ini (bisa mengecil karena papan ketik)
    const inset = vv ? Math.max(0, realH - vv.height - vv.offsetTop) : 0; // bagian yang tertutup papan ketik
    const dpr = window.devicePixelRatio || 1;
    const k = this.k = guiScale(w, h, dpr, this.ctx.options.chat.scale, this.ctx.options.guiScale);
    const pad = 2 * k, barH = BAR_H * k, insetDev = Math.round(inset * dpr);
    const barW = Math.max(80 * k, Math.round(w * dpr) - 2 * pad);
    const bg = `rgba(0,0,0,${this.ctx.options.chat.opacity})`; // sama dengan latar baris riwayat

    const b = this.bar.style;
    b.width = barW + "px"; b.height = barH + "px";
    b.transform = `scale(${1 / dpr}) translate(${pad}px,${-(insetDev + pad)}px)`;

    const sendW = SEND_W * k, gap = 2 * k, inW = barW - sendW - gap;
    const is = this.input.style;
    is.height = barH + "px"; is.lineHeight = barH + "px"; is.fontSize = FONT_PX * k + "px";
    is.padding = `0 ${8 * k}px 0 ${2 * k}px`; // kanan lebih lebar: ruang untuk kursor "_" di ujung teks
    is.background = bg;
    const ss = this.send.style;
    ss.width = sendW + "px"; ss.height = barH + "px"; ss.marginLeft = gap + "px"; ss.background = bg;

    const label = [{ text: "Kirim", color: "white" }];
    drawSegs(this.sendCv, label, SEND_W, TEXT_H, Math.floor((SEND_W - textWidth("Kirim")) / 2));
    this.sendCv.style.cssText = `position:absolute;left:0;top:${k}px;width:${SEND_W * k}px;height:${TEXT_H * k}px;${PIXELATED}`;

    this.inGui = Math.max(8, Math.floor(inW / k) - 4);
    const ts = this.txt.style;
    ts.left = 2 * k + "px"; ts.top = k + "px"; ts.width = this.inGui * k + "px"; ts.height = TEXT_H * k + "px";
    this.mkey = null;
    this.barBottom = insetDev + pad + barH;
    this.drawSuggest();
    this.mirror(performance.now());

    this.view.setFocused(true);
    const bottom = (insetDev + pad + barH + (GAP + this.extraGui) * k) / dpr;
    this.view.layout(w, h, bottom, realH - vv_top(vv) - bottom);
    this.onPlaced({ k, dpr, realH, insetDev, pad, barH });
  }

  // Kait untuk subkelas (layar sleep): ketukan di luar kolom input, sentuhan yang bukan urusan layar chat, dan tata letak selesai
  outsideTap() { this.close(); }
  ignoresTouch() { return false; }
  onPlaced() {}

  // Hitung ulang saran dari teks sampai kursor
  refreshSuggest(reset) {
    const inp = this.input;
    if (!inp) return;
    const cur = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
    const r = suggestFor(this.ctx, inp.value.slice(0, cur));
    this.sgList = r.list; this.sgStart = r.start;
    const view = inspectInput(inp.value, r.list.length > 0);
    this.hl = { text: inp.value, segs: view.segs }; this.tip = view.tip;
    if (reset || this.sgSel >= r.list.length) this.sgSel = 0;
    this.mkey = null;
    this.drawSuggest();
  }

  drawSuggest() {
    if (!this.sg) return;
    const tip = !this.sgList.length ? this.tip : null;
    if ((!this.sgList.length && !tip) || !this.k) return this.sg.hide();
    const k = this.k, dpr = window.devicePixelRatio || 1;
    const sx = Math.round(this.input.scrollLeft / k);
    const at = tip ? tip.at : this.sgStart;
    const x = (4 + textWidth(this.input.value.slice(0, at)) - sx - 1) * k; // sejajar kata yang diketik / posisi error
    const screenW = Math.round(Viewport.width() * dpr);
    if (tip) this.sg.show({ list: [tip.text], sel: -1, x, bottom: this.barBottom, k, dpr, screenW, tip: true });
    else this.sg.show({ list: this.sgList, sel: this.sgSel, x, bottom: this.barBottom, k, dpr, screenW });
  }

  // Isi kolom input dengan teks (command yang salah) dan taruh kursor di ujung, siap diperbaiki
  fillInput(text) {
    const inp = this.input;
    if (!inp) return;
    inp.value = String(text).slice(0, inp.maxLength);
    inp.focus({ preventScroll: true });
    try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (err) { /* tanpa seleksi */ }
    this.refreshSuggest(true);
  }

  // Ganti kata yang sedang diketik dengan saran ke-i (Tab, klik mouse, atau ketuk) lalu tambah satu spasi
  applySuggest(i) {
    const item = this.sgList[i], inp = this.input;
    if (item === undefined || !inp) return;
    const cur = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
    const r = applyCompletion(inp.value, cur, this.sgStart, item, inp.maxLength);   // + tepat satu spasi: "/gamemode "
    inp.value = r.value;
    const pos = r.pos;
    inp.focus({ preventScroll: true });
    try { inp.setSelectionRange(pos, pos); } catch (err) { /* tanpa seleksi */ }
    this.refreshSuggest(true);
  }

  // Sisa saran terpilih yang belum diketik (hanya bila kursor di ujung teks), digambar abu-abu setelah teks
  ghost(val, a, e) {
    const item = this.sgList[this.sgSel];
    if (!item || a !== e || e < val.length) return "";
    const typed = val.slice(this.sgStart);
    return item.toLowerCase().startsWith(typed.toLowerCase()) ? item.slice(typed.length) : "";
  }

  // Gambar ulang teks kolom input (dan kursor berkedip) bila ada yang berubah
  mirror(now) {
    const inp = this.input;
    if (!inp || !this.k) return;
    const val = inp.value, a = inp.selectionStart == null ? val.length : inp.selectionStart;
    const e = inp.selectionEnd == null ? a : inp.selectionEnd;
    const sl = Math.round(inp.scrollLeft), blink = Math.floor(now / 500) % 2 === 0;
    const ghost = this.ghost(val, a, e);
    const key = `${val}\u0001${a},${e},${sl},${blink},${this.inGui},${ghost},${this.sgSel}`;
    if (key === this.mkey) return;
    this.mkey = key;
    try {
      const sx = Math.round(sl / this.k);                      // geseran gulir kolom (px GUI)
      const segs = this.hl.segs && this.hl.text === val ? this.hl.segs.slice() : [{ text: val, color: "white" }];
      if (ghost) segs.push({ text: ghost, color: GHOST_COLOR });
      const caret = a === e && blink;
      const atEnd = e >= val.length;
      if (caret && atEnd && !ghost) segs.push({ text: "_", color: "white" }); // kursor di ujung teks = garis bawah, seperti Minecraft
      const cx = textWidth(val.slice(0, e)) - sx;
      const put = (img, x, y) => {
        const i = (y * img.width + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] = 255;
      };
      const bar = caret && (!atEnd || ghost) ? img => {
        if (atEnd) { // ada saran: garis bawah ditimpa di atas teks abu-abu (tidak menggeser saran)
          for (let x = Math.max(0, cx); x < Math.min(this.inGui, cx + 5); x++) put(img, x, 8);
          return;
        }
        const x = Math.max(0, Math.min(this.inGui - 1, cx - 1)); // kursor di tengah teks = garis tegak 1 px
        for (let y = 0; y < TEXT_H - 1; y++) put(img, x, y);
      } : null;
      drawSegs(this.txt, segs, this.inGui, TEXT_H, -sx, bar);
      inp.style.color = "transparent"; inp.style.webkitTextFillColor = "transparent"; // teks asli disembunyikan
    } catch (err) {
      inp.style.color = "#fff"; inp.style.webkitTextFillColor = "#fff"; // gagal menggambar: pakai teks asli
    }
  }

  submit() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    submitChat(ctx, this.input.value);
    this.close();
  }

  close() {
    if (this.ctx && this.ctx.screens) this.ctx.screens.close("chat");
  }

  update() {
    const now = performance.now();
    this.view.tick(now);
    this.mirror(now);
  }

  dispose() {
    this.root.removeEventListener("click", this.onClick);
    this.root.removeEventListener("mousedown", this.onMouseDown);
    this.input.removeEventListener("keydown", this.onKey);
    this.input.removeEventListener("input", this.onInput);
    this.input.removeEventListener("keyup", this.onKeyUp);
    this.sg.dispose();
    this.sg = null;
    if (this.vv) {
      this.vv.removeEventListener("resize", this.onVV);
      this.vv.removeEventListener("scroll", this.onVV);
    }
    this.input.blur();
    this.view.dispose();
    this.view = null; this.vv = null; this.input = null; this.send = null; this.sendCv = null; this.txt = null; this.bar = null;
    super.dispose();
  }
}
