import { Screen } from "../../core/screen/screen.js";
import { guiScale } from "../../core/platform/gui-scale.js";
import { textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { installMod, removeMod, setModEnabled, restartNeeded } from "../../cargo/index.js";
import { MenuButton } from "../pause/menu-button.js";
import { SearchField } from "../../ui/ui-search.js";
import { ModsChrome } from "./mods-chrome.js";
import { ModList } from "./mod-list.js";
import { ScrollBox } from "./scroll-box.js";
import { buildHeader } from "./mod-header.js";
import { buildDetail } from "./mod-detail.js";
import { textCanvas, fit } from "./mod-text.js";
import { listRows, showingLabel } from "./mods-filter.js";
import { ModMenuConfig as C, MM_OPTIONS } from "./mods-config.js";
import { TITLE, TITLE_Y, SEARCH_Y, BTN, HINT_Y, layoutFor } from "./mods-layout.js";

const DROP = ["Drop .hm files here", "or tap Add Mod"];
const HINT_COLOR = "#a8a8a8", NOTICE_COLOR = "#ff5555", OK_COLOR = "#55ff55", NOTICE_MS = 4500;

// Layar Mods (port Mod Menu): judul, kolom cari + tombol filter, "Showing n mods", daftar mod (kiri) dan detail mod terpilih (kanan):
// ikon, nama + lencana, versi, penulis, gear Configure, tombol Website/Issues, deskripsi, Links, License, Credits. Footer: Open Mods Folder + Done.
// Dibuka dari tombol "Mods" di menu jeda (screens.replace("mods")); dunia berhenti selama terbuka. Footer: Add Mod (pilih berkas .hm; berkas juga bisa
// diseret ke jendela), Mods Folder (lokasi folder mods/) atau Restart Game (bila ada perubahan yang butuh mulai ulang), dan Done. Mod yang bukan
// bawaan punya tombol Disable/Enable dan Delete di bawah header. Hasil aksi tampil beberapa detik di kanan-atas (hijau = berhasil, merah = gagal).
export class ModsScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    this.root.style.pointerEvents = "auto";   // modal: menelan semua sentuhan agar tidak tembus ke dunia/HUD
    this.root.style.touchAction = "none";
    this.onTouchMove = e => e.preventDefault();
    this.onMenu = e => e.preventDefault();
    this.root.addEventListener("touchmove", this.onTouchMove, { passive: false });
    this.root.addEventListener("contextmenu", this.onMenu);
    const stage = this.stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;";
    this.root.appendChild(stage);

    this.chrome = new ModsChrome(stage);   // dipasang lebih dulu agar di bawah semua isi
    this.query = "";
    this.expanded = new Set();
    this.filtersOpen = false;
    this.counts = { mods: 0, libs: 0 };
    this.notice = null;
    this.sel = null;
    this.g = this.L = this.header = null;
    this.texts = []; this.buttons = []; this.hintEls = []; this.labelEl = null; this.hits = [];
    this.list = new ModList(stage, ctx, { onSelect: d => this.onSelect(d), onToggle: id => this.toggle(id), isOpen: id => this.expanded.has(id) });
    this.detail = new ScrollBox(stage, (x, y) => this.detailTap(x, y));
    this.search = new SearchField(stage, q => { this.query = q; this.refilter(); }, { hint: "Search for mods" });

    this.onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.done(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.list.move(e.key === "ArrowDown" ? 1 : -1); }
    };
    this.onDragOver = e => { e.preventDefault(); };
    this.onDrop = e => {
      e.preventDefault();
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) this.addFile(f);
    };
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("dragover", this.onDragOver);
    window.addEventListener("drop", this.onDrop);
    this.refilter();
  }

  onShow() {
    try { if (window.matchMedia("(pointer: fine)").matches) this.search.focus(); } catch (err) { /* tanpa fokus otomatis */ }
  }

  done() { this.ctx.screens.replace("pause"); }

  refilter() {
    const { rows, counts } = listRows(this.query, this.expanded);
    this.counts = counts;
    const sel = this.list.setRows(rows);
    this.drawLabel();
    if (sel !== this.sel) this.onSelect(sel);
  }

  toggle(id) {
    if (this.expanded.has(id)) this.expanded.delete(id); else this.expanded.add(id);
    this.refilter();
  }

  onSelect(def) {
    this.sel = def;
    if (this.g) this.buildPane();
  }

  // Berkas mod dijatuhkan ke jendela / dipilih lewat tombol Add Mod
  addFile(file) {
    return this.report(installMod(file), r => [`Added ${r.id}`, r.restart ? "Restart game to apply" : "Loaded"]);
  }

  pickFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".hm,.zip,application/zip,application/octet-stream";
    input.multiple = true;
    input.onchange = () => { for (const f of Array.from(input.files || [])) this.addFile(f); };
    input.click();
  }

  // Jalankan aksi mod (promise -> { ok, reason?, restart? }), tampilkan hasilnya, lalu segarkan daftar + panel kanan + footer
  report(promise, okLines) {
    return promise.then(r => r, () => ({ ok: false, reason: "Something went wrong" })).then(r => {
      if (!this.stage) return;
      this.showNotice(r.ok ? okLines(r) : [r.reason || "Could not add mod", ""], r.ok);
      this.refilter();
      this.relayout();
    });
  }

  manageActions() {
    return {
      toggle: def => this.report(setModEnabled(def.id, def.state === "disabled"), r => [def.state === "disabled" ? "Mod disabled" : "Mod enabled", r.restart ? "Restart game to apply" : ""]),
      remove: def => this.report(removeMod(def.id), r => ["Mod deleted", r.restart ? "Restart game to apply" : ""])
    };
  }

  // Mods Folder: jendela File Manager (jelajah, ganti nama, hapus, edit, impor) di folder mods/
  openFiles() {
    this.ctx.screens.replace("files", { path: "mods" });
  }

  showNotice(lines, ok = false) {
    this.notice = { lines, ok, until: performance.now() + NOTICE_MS };
    this.drawHint();
  }

  at(cv, x, y) {
    const g = this.g;
    cv.style.cssText = `position:absolute;display:block;pointer-events:none;${PIXELATED}left:${g.ox0 + x * g.k}px;top:${g.oy0 + y * g.k}px;width:${cv.width * g.k}px;height:${cv.height * g.k}px;`;
    this.stage.appendChild(cv);
    return cv;
  }

  drawLabel() {
    if (this.labelEl && this.labelEl.parentNode) this.labelEl.parentNode.removeChild(this.labelEl);
    this.labelEl = null;
    if (this.g) this.labelEl = this.at(textCanvas(showingLabel(this.counts), "#ffffff"), this.L.searchX, this.L.labelY);
  }

  drawHint() {
    for (const el of this.hintEls) if (el.parentNode) el.parentNode.removeChild(el);
    this.hintEls = [];
    if (!this.g) return;
    const n = this.notice, lines = n ? n.lines : DROP, color = n ? (n.ok ? OK_COLOR : NOTICE_COLOR) : HINT_COLOR;
    lines.forEach((raw, i) => {
      if (!raw) return;
      const t = fit(raw, this.L.rightW - 8);
      this.hintEls.push(this.at(textCanvas(t, color), this.L.hintCx - Math.floor(textWidth(t) / 2), HINT_Y[i]));
    });
  }

  onResize(w, h) {
    const dpr = window.devicePixelRatio || 1, W = Math.round(w * dpr), H = Math.round(h * dpr);
    const k = guiScale(w, h, dpr, this.ctx.options.guiScale);   // satu skala GUI untuk semua screen
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    this.g = { k, W, H, gw, gh, ox0: Math.floor((W - gw * k) / 2), oy0: Math.floor((H - gh * k) / 2) };
    this.stage.style.transform = `scale(${1 / dpr})`;
    this.relayout();
  }

  // Susun ulang semua elemen yang bergantung ukuran/filter: judul, kolom cari, tombol, label, daftar, detail
  relayout() {
    const g = this.g, k = g.k, L = this.L = layoutFor(g.gw, g.gh, this.filtersOpen);
    for (const t of this.texts) if (t.parentNode) t.parentNode.removeChild(t);
    this.texts = [];
    for (const b of this.buttons) b.dispose();
    this.buttons = [];
    this.texts.push(this.at(textCanvas(TITLE, "#ffffff"), Math.floor((L.paneW - textWidth(TITLE)) / 2), TITLE_Y));
    this.search.place(g.ox0 + L.searchX * k, g.oy0 + SEARCH_Y * k, k, L.searchW);

    const add = (item, act) => { const b = new MenuButton(this.stage, item, true, act); b.place(g.ox0, g.oy0, k); this.buttons.push(b); return b; };
    const filter = add({ id: "flt", x: L.filterX, y: SEARCH_Y, w: BTN, icon: "modmenu/filters" }, () => { this.filtersOpen = !this.filtersOpen; this.relayout(); });
    filter.setSelected(this.filtersOpen);
    if (this.filtersOpen) {
      [[MM_OPTIONS[0], L.filterRow.x1], [MM_OPTIONS[1], L.filterRow.x2]].forEach(([opt, x], i) => {
        const b = add({ id: "fo" + i, x, y: L.filterRow.y, w: L.filterRow.w, label: C.text(opt) }, () => { C.toggle(opt.key); b.setLabel(C.text(opt)); this.refilter(); });
      });
    }
    const restart = restartNeeded();
    const F = restart ? L.foot4 : L.foot;   // bila ada perubahan yang butuh mulai ulang: tombol Restart Game muncul (empat tombol)
    add({ id: "f0", x: F.x[0], y: F.y, w: F.w, label: "Add Mod" }, () => this.pickFile());
    add({ id: "f1", x: F.x[1], y: F.y, w: F.w, label: "Mods Folder" }, () => this.openFiles());
    if (restart) add({ id: "f3", x: F.x[2], y: F.y, w: F.w, label: "Restart" }, () => window.location.reload());
    add({ id: "f2", x: F.x[restart ? 3 : 2], y: F.y, w: F.w, label: "Done" }, () => this.done());

    this.chrome.place({ W: g.W, H: g.H, ox0: g.ox0, oy0: g.oy0, k, listTop: L.listTop, listBottom: L.listBottom, paneW: L.paneW, rightX: L.rightX });
    this.list.layout(g, { x: 0, y: L.listTop, w: L.paneW, h: L.listBottom - L.listTop });
    this.drawLabel();
    this.drawHint();
    this.buildPane();
  }

  // Panel kanan: header mod terpilih + panel deskripsi gulir
  buildPane() {
    const g = this.g, L = this.L, k = g.k;
    if (this.header) this.header.dispose();
    this.header = null;
    if (!this.sel) {
      this.chrome.placeRight(null);
      this.detail.clear(); this.detail.setContent(0); this.detail.place(0, 0, 0, 0, k);
      return;
    }
    this.header = buildHeader(this.stage, this.ctx, g, { x: L.rightX, w: L.rightW }, this.sel, url => this.ctx.screens.replace("confirm-link", { url, back: "mods" }), this.manageActions());
    const top = this.header.panelTop;
    this.chrome.placeRight(top);
    this.detail.place(g.ox0 + L.rightX * k, g.oy0 + top * k, L.rightW * k, Math.max(0, L.listBottom - top) * k, k);
    this.hits = buildDetail(this.detail, this.sel, this.ctx, L.rightW, k).hits;
    this.detail.setScroll(0);
  }

  detailTap(x, y) {
    const h = this.hits.find(t => x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1);
    if (h) this.ctx.screens.replace("confirm-link", { url: h.url, back: "mods" });
  }

  update() {
    const now = performance.now();
    if (this.search) this.search.mirror(now);
    if (this.notice && now > this.notice.until) { this.notice = null; this.drawHint(); }
  }

  dispose() {
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("dragover", this.onDragOver);
    window.removeEventListener("drop", this.onDrop);
    this.root.removeEventListener("touchmove", this.onTouchMove);
    this.root.removeEventListener("contextmenu", this.onMenu);
    if (this.header) this.header.dispose();
    for (const b of this.buttons) b.dispose();
    this.buttons = [];
    this.list.dispose();
    this.detail.dispose();
    this.search.dispose();
    this.chrome.dispose();
    this.list = this.detail = this.search = this.chrome = this.stage = this.header = null;
    super.dispose();
  }
}
