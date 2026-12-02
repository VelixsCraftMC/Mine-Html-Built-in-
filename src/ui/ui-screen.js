import { Screen } from "../core/screen/screen.js";
import { drawSegs, segsWidth, PIXELATED } from "../features/chat/pixel-text.js";
import { MenuChrome } from "../screens/pause/menu-chrome.js";
import { Tooltip } from "../screens/inventory/tooltip.js";
import { SearchField } from "./ui-search.js";
import { UiSurface } from "./ui-surface.js";
import { UiElement } from "./ui-element.js";
import { UiRow } from "./ui-controls.js";
import { richText } from "./ui-label.js";
import * as M from "./ui-metrics.js";

// Template screen: judul + isi bergulir + footer. Cara pakai (satu file, lihat screens/ui-demo/):
//
//   class MyScreen extends UiScreen {
//     constructor(ctx) {
//       super(ctx, { title: "My Screen", footer: "bottom" });      // footer: "bottom" | "top" | "none"
//       this.setBody([ heading("Section"), text("Hello **bold**"), slider({...}), buttonRow([...]) ]);
//       this.setFooter([{ label: "Done", onClick: () => this.close() }]);
//     }
//   }
//
// Lalu daftarkan di screens/index.js. Letak footer:
//   "bottom"  judul di atas, footer di bawah layar (seperti Video Settings)
//   "top"     judul di atas, footer = strip tombol tepat di bawah judul, isi di bawahnya
//   "none"    hanya judul + isi sampai tepi bawah layar (tutup lewat tombol di dalam isi)
// Opsi: title, footer, colW (lebar kolom isi, bawaan 310), headH, footH (tinggi judul / footer, bawaan 33),
// search: { hint, onChange(teks) } = kolom cari di bawah judul (headH jadi 37; Video Settings, Debug Options).
// Tombol kembali / Esc dikelola ScreenManager.back(): isi `back: "<id>"` pada daftar screens/index.js ("close" = tutup).
// Elemen dibuat dengan fungsi di ui-kit.js; tooltip (tip: "...") muncul saat widget ditahan jari atau disorot mouse.
export class UiScreen extends Screen {
  constructor(ctx, o = {}) {
    super(ctx);
    this.o = Object.assign({ title: "", footer: "bottom", colW: M.BLOCK_W, headH: o.search ? 37 : M.HEAD_H, footH: M.FOOT_H }, o);
    if (!M.FOOTERS.includes(this.o.footer)) this.o.footer = "bottom";
    this.root.style.pointerEvents = "auto";   // modal: menelan semua sentuhan agar tidak tembus ke dunia/HUD
    this.root.style.touchAction = "none";
    this.onTouchMove = e => e.preventDefault();
    this.onMenu = e => e.preventDefault();
    this.root.addEventListener("touchmove", this.onTouchMove, { passive: false });
    this.root.addEventListener("contextmenu", this.onMenu);

    const stage = this.stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;";
    this.root.appendChild(stage);
    this.chrome = new MenuChrome(stage);   // dipasang paling awal: di bawah judul, isi, dan footer

    this.titleCv = document.createElement("canvas");
    this.titleCv.style.cssText = `position:absolute;display:block;${PIXELATED}`;
    stage.appendChild(this.titleCv);
    this.titleW = 0;
    this.setTitle(this.o.title);

    const hooks = { tip: (t, x, y) => this.showTip(t, x, y), hideTip: () => this.tip && this.tip.hide() };
    this.body = new UiSurface(stage, Object.assign({ colW: this.o.colW }, hooks));
    this.foot = this.o.footer === "none" ? null : new UiSurface(stage, Object.assign({ colW: this.o.colW, pad: 0, valign: "center", bar: false }, hooks));

    const layer = this.tipLayer = document.createElement("div");   // lapisan berskala k di atas kisi GUI, untuk tooltip
    layer.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:30;";
    stage.appendChild(layer);
    this.tip = new Tooltip(layer);
    const sr = this.o.search;
    this.search = sr ? new SearchField(stage, sr.onChange, { w: 200, h: 15, hint: sr.hint }) : null;
    this.g = null;
  }

  update() {
    if (this.search) this.search.mirror(performance.now());
  }

  setTitle(title) {
    const segs = richText(title || "", { color: "white" });
    this.titleW = segsWidth(segs);
    drawSegs(this.titleCv, segs, this.titleW + 2, 10);
    if (this.g) this.onResize(window.innerWidth, window.innerHeight);
  }

  // Mengganti isi daftar: array elemen (lihat ui-kit.js). top = true: gulir kembali ke atas (mis. hasil pencarian baru)
  setBody(items, top) {
    this.body.set(items);
    if (top && this.body.laid) this.body.setScroll(0);
  }

  // Mengganti footer: array elemen, atau array definisi tombol [{ label, onClick, ... }] yang dibungkus jadi satu baris selebar jumlahnya
  setFooter(items) {
    if (!this.foot) return;
    const els = items.some(it => it instanceof UiElement) ? items : [new UiRow(items, { w: M.footerWidth(items.length, this.o.colW) })];
    this.foot.set(els);
  }

  // Tutup screen ini (bawaan tombol Done)
  close() {
    if (this.ctx && this.ctx.screens) this.ctx.screens.close(this.id);
  }

  // Gambar ulang semua widget yang tampil (setelah keadaan game berubah dari luar)
  refresh() {
    this.body.refresh(false);
    if (this.foot) this.foot.refresh(false);
  }

  // Tooltip di kanan-atas titik sentuh (px GUI). Widget disabled mendapat catatan abu-abu (target.note) di bawah penjelasannya.
  showTip(t, cx, cy) {
    const g = this.g;
    if (!g || !this.tip || !t.tip) return;
    const rows = Array.isArray(t.tip) ? t.tip.slice(0, 14) : M.wrap(t.tip, M.TIP_W).slice(0, 14).map(text => ({ text }));
    if (!t.enabled && t.note) rows.push({ text: t.note, color: "gray" });
    if (!rows.length) return;
    rows[0].flat = true;
    const dpr = window.devicePixelRatio || 1;
    this.tip.show(rows, (cx * dpr - g.ox0) / g.k + 12, (cy * dpr - g.oy0) / g.k - 12, { minX: 0, maxX: g.gw, minY: 0, maxY: g.gh });
  }

  onResize(w, h) {
    const o = this.o, f = M.frameFor(w, h, this.ctx.options.guiScale, o.colW + 2 * (M.BAR_W + M.BAR_GAP));
    const { k, gw, gh, ox0, oy0 } = f;
    this.g = f;
    const z = M.zones(o.footer, gh, o.headH, o.footH);
    this.stage.style.transform = `scale(${1 / f.dpr})`;
    this.chrome.place({
      W: f.W, H: f.H, oy0, k,
      head: o.footer === "top" ? o.headH + o.footH : o.headH,   // footer "top" menyatu dengan strip judul
      foot: o.footer === "bottom" ? o.footH : 0
    });
    const t = this.titleCv.style;
    t.left = (ox0 + Math.floor((gw - this.titleW) / 2) * k) + "px";
    t.top = (oy0 + (this.search ? 3 : Math.floor(o.headH / 2) - 4) * k) + "px";
    if (this.search) this.search.place(ox0 + Math.floor((gw - 200) / 2) * k, oy0 + 17 * k, k);
    t.width = this.titleCv.width * k + "px";
    t.height = 10 * k + "px";
    this.tipLayer.style.left = ox0 + "px";
    this.tipLayer.style.top = oy0 + "px";
    this.tipLayer.style.transform = `scale(${k})`;
    this.body.layout({ k, ox0, oy0, gw, top: z.body.y, bottom: z.body.y + z.body.h });
    if (this.foot) this.foot.layout({ k, ox0, oy0, gw, top: z.foot.y, bottom: z.foot.y + z.foot.h });
  }

  dispose() {
    this.root.removeEventListener("touchmove", this.onTouchMove);
    this.root.removeEventListener("contextmenu", this.onMenu);
    if (this.search) this.search.dispose();
    this.body.dispose();
    if (this.foot) this.foot.dispose();
    this.tip.dispose();
    this.chrome.dispose();
    this.body = this.foot = this.tip = this.tipLayer = this.chrome = this.titleCv = this.stage = this.g = null;
    super.dispose();
  }
}
