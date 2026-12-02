import { Screen, MENU_DIM } from "../../core/screen/screen.js";
import { panelScale } from "../../core/platform/gui-scale.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { DoubleTap } from "../../features/inventory/double-tap.js";
import { ItemCatalog } from "../../features/creative/item-catalog.js";
import { ItemAnim } from "../../features/items/index.js";
import { CreativeTabs } from "../../features/creative/creative-tabs.js";
import { SlotView } from "../inventory/slot-view.js";
import { Tooltip } from "../inventory/tooltip.js";
import { dropStack } from "../inventory/drop-out.js";
import { ContainerMenu } from "./container-menu.js";
import * as L from "./container-layout.js";

const TAP_SLOP = 10;        // geseran jari (px CSS) di bawah ini dianggap ketukan
const LONG_MS = 450;        // tahan diam selama ini (sentuh) = klik kanan (ambil separuh / taruh satu)
const MAX_REACH2 = 64;      // jarak maks ke chest (8 blok), seperti Minecraft
const Z = "10050";          // di atas seluruh HUD (hotbar HUD memakai z-index 9999)

const div = (css, parent) => {
  const d = document.createElement("div");
  d.style.cssText = css;
  if (parent) parent.appendChild(d);
  return d;
};

// Layar container chest ala Minecraft Java: ketuk chest = buka; panel judul "Chest" / "Large Chest" + isi chest + tas + hotbar.
//   Ketuk slot = ambil / taruh / gabung / tukar. Tahan (sentuh) atau klik kanan (mouse) = separuh / satu.
//   Ketuk 2x di slot (atau Shift + klik) = pindah cepat ke sisi seberang. Angka 1-9 di atas slot = tukar dengan hotbar (komputer).
//   Tangan kosong + sentuh/arahkan kursor ke item = tooltip nama item. Ketuk di luar panel = buang yang dibawa; tutup lewat tombol X, E, atau Esc.
// Dunia tetap berjalan di belakang (tidak pausesGame). Tutup chest membuka saat layar ini terbuka (animasi tutup).
export class ContainerScreen extends Screen {
  constructor(ctx, params) {
    super(ctx);
    const store = ctx.chests, chest = store ? store.at(params.x, params.y, params.z) : null;
    this.chest = chest;
    const rs = this.root.style;
    rs.pointerEvents = "auto";
    rs.touchAction = "none";
    rs.userSelect = rs.webkitUserSelect = "none";
    rs.background = MENU_DIM;
    rs.visibility = "hidden";                 // tampil setelah tekstur panel siap
    rs.zIndex = Z;
    this.p = null;                            // gestur yang sedang berjalan
    this.hoverEl = null;
    this.last = null;                         // posisi pointer terakhir (px GUI, pojok kiri-atas ikon yang dibawa)
    this.dbl = new DoubleTap();
    this.sig = "";
    this.opened = false;
    this.k = 1;
    this.slots = [];
    if (!chest) { this.menu = null; return; }
    const view = this.view = store.view(chest);
    this.menu = new ContainerMenu(ctx.inventory, view.groups);
    this.lay = L.layout(view.rows);
    this.bounds = { minX: 0, maxX: L.PANEL_W, minY: 0, maxY: this.lay.h };
    this.build();
    this.bind();
  }

  build() {
    const lay = this.lay, ctx = this.ctx;
    const panel = this.panel = div(`position:absolute;left:0;top:0;width:${L.PANEL_W}px;height:${lay.h}px;transform-origin:0 0;${PIXELATED}`, this.root);
    const bg = `background:url('${L.TEX}') 0 0/256px 256px no-repeat;${PIXELATED}`;
    div(`position:absolute;left:0;top:0;width:${L.PANEL_W}px;height:${lay.topH}px;pointer-events:none;${bg}`, panel);
    div(`position:absolute;left:0;top:${lay.topH}px;width:${L.PANEL_W}px;height:96px;pointer-events:none;` +
      `background:url('${L.TEX}') 0 -126px/256px 256px no-repeat;${PIXELATED}`, panel);
    this.label(panel, this.view.title, lay.title);
    this.label(panel, "Inventory", lay.invLabel);
    for (let i = 0; i < this.menu.size; i++) {   // slot chest
      this.slots.push(new SlotView(panel, lay.chest.x + (i % L.COLS) * L.SLOT, lay.chest.y + Math.floor(i / L.COLS) * L.SLOT, "c", i));
    }
    for (let i = 9; i < 36; i++) {               // tas utama 3 baris
      const r = Math.floor((i - 9) / L.COLS), c = (i - 9) % L.COLS;
      this.slots.push(new SlotView(panel, lay.main.x + c * L.SLOT, lay.main.y + r * L.SLOT, "inv", i));
    }
    for (let i = 0; i < 9; i++) this.slots.push(new SlotView(panel, lay.hotbar.x + i * L.SLOT, lay.hotbar.y, "inv", i));
    this.buildCloseButton(panel);
    this.held = new SlotView(panel, 0, 0, "held", 0);
    this.held.el.style.pointerEvents = "none";
    this.held.el.style.zIndex = "20";
    this.held.el.style.display = "none";
    this.tip = new Tooltip(panel);
    const img = new Image();                     // panel tampil setelah gambar latar siap (tanpa kedip)
    const show = () => { if (this.root) this.root.style.visibility = ""; };
    img.onload = () => (img.decode ? img.decode().then(show, show) : show());
    img.onerror = show;
    img.src = L.TEX;
    this.img = img;
  }

  label(panel, text, pos) {
    const cv = document.createElement("canvas"), tw = textWidth(text);
    drawSegs(cv, [{ text, color: L.TITLE_COLOR }], tw + 1, 10, 0, null, false);   // label container: tanpa bayangan
    cv.style.cssText = `position:absolute;left:${pos.x}px;top:${pos.y - 1}px;width:${tw + 1}px;height:10px;pointer-events:none;${PIXELATED}`;
    panel.appendChild(cv);
  }

  // Kotak "X" di kanan atas panel (sama dengan layar inventory)
  buildCloseButton(panel) {
    const x = L.PANEL_W + L.CLOSE.gap, y = L.CLOSE.dy, S = L.CLOSE.size;
    const el = this.closeBtn = div(`position:absolute;left:${x}px;top:${y}px;width:${S}px;height:${S}px;z-index:3;touch-action:none;` +
      `background:rgba(0,0,0,${this.ctx.options.chat.opacity});`, panel);
    el.dataset.k = "close"; el.dataset.i = "0"; el._gx = x; el._gy = y;
    const tw = textWidth("X"), cv = document.createElement("canvas");
    drawSegs(cv, [{ text: "X", color: "white" }], S, 10, Math.floor((S - tw) / 2));
    cv.style.cssText = `position:absolute;left:0;top:${Math.floor((S - 10) / 2)}px;width:${S}px;height:10px;pointer-events:none;${PIXELATED}`;
    el.appendChild(cv);
  }

  bind() {
    this.onDown = e => this.pointerDown(e);
    this.onMove = e => this.pointerMove(e);
    this.onUp = e => this.pointerUp(e);
    this.onCancel = () => { this.cancelPress(); this.p = null; this.hover(null); };
    this.onMenu = e => e.preventDefault();
    this.onKey = e => this.keyDown(e);
    const r = this.root;
    r.addEventListener("pointerdown", this.onDown);
    r.addEventListener("pointermove", this.onMove);
    r.addEventListener("pointerup", this.onUp);
    r.addEventListener("pointercancel", this.onCancel);
    r.addEventListener("contextmenu", this.onMenu);
    window.addEventListener("keydown", this.onKey);
  }

  onShow() {
    if (!this.chest) { this.close(); return; }
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();   // mouse dilepas (komputer)
    this.ctx.chests.openBy(this.chest);                                                        // tutup chest terbuka
    this.opened = true;
    this.refresh();
  }

  // Tumpukan yang masih dibawa kembali ke tas (sisa yang tak muat dibuang ke dunia); tutup chest menutup
  onHide() {
    const m = this.menu, ctx = this.ctx;
    this.cancelPress();
    if (m && !m.empty) {
      const left = ctx.inventory.add(m.cid, m.cn);
      if (left > 0) dropStack(ctx, m.cid, left);
      m.clearCursor();
    }
    if (this.opened && ctx.chests) ctx.chests.closeBy(this.chest);
    this.opened = false;
  }

  close() {
    if (this.ctx && this.ctx.screens) this.ctx.screens.close("container");
  }

  // ---------- tata letak ----------
  onResize(w, h) {
    if (!this.panel) return;
    const dpr = window.devicePixelRatio || 1, lay = this.lay;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const k = this.k = panelScale(W, H, this.ctx.options.guiScale);   // sama dengan inventory kreatif (gui-scale.js)
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    const left = Math.floor((gw - L.PANEL_W) / 2), top = Math.max(0, Math.floor((gh - lay.h) / 2));
    const ox = Math.floor((W - gw * k) / 2) + left * k, oy = Math.floor((H - gh * k) / 2) + top * k;   // px perangkat
    const s = this.panel.style;
    s.left = (ox / dpr) + "px";
    s.top = (oy / dpr) + "px";
    s.transform = `scale(${k / dpr})`;
    this.bounds = { minX: -left, maxX: gw - left, minY: -top, maxY: gh - top };
  }

  // ---------- tampilan ----------
  refresh() {
    const m = this.menu;
    if (!m) return;
    const sig = `${this.ctx.inventory.version}|${m.version}|${ItemAnim.sig()}`;
    if (sig === this.sig) return;
    this.sig = sig;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.set(m.id(s.kind, s.index), m.n(s.kind, s.index));
    }
    this.held.set(m.cid, m.cn);
    this.held.el.style.display = m.cn > 0 ? "block" : "none";
    if (m.cn > 0 && this.last) this.held.moveTo(this.last.x, this.last.y);
    this.updateTip();
  }

  update() {
    const ctx = this.ctx, pl = ctx.player, c = this.chest, store = ctx.chests;
    if (pl.dead || pl.spectator || !store || !c || store.at(c.x, c.y, c.z) !== c) { this.close(); return; }   // chest hilang / mati / spectator
    const dx = c.x + 0.5 - pl.pos[0], dy = c.y + 0.5 - (pl.pos[1] + pl.eye), dz = c.z + 0.5 - pl.pos[2];
    if (dx * dx + dy * dy + dz * dz > MAX_REACH2) { this.close(); return; }                            // terlalu jauh
    this.refresh();
  }

  // ---------- sentuhan / mouse ----------
  guiPos(e) {
    const r = this.panel.getBoundingClientRect(), s = r.width / L.PANEL_W || 1;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }

  hitAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const hit = el && el.closest ? el.closest("[data-k]") : null;
    return hit && this.root.contains(hit) ? hit : null;
  }

  moveHeld(e) {
    const g = this.guiPos(e);
    this.last = { x: Math.round(g.x - 8), y: Math.round(g.y - 8) };
    if (this.held.el.style.display !== "none") this.held.moveTo(this.last.x, this.last.y);
    if (this.hoverEl) this.updateTip();
  }

  cancelPress() {
    if (this.p && this.p.timer) { clearTimeout(this.p.timer); this.p.timer = 0; }
  }

  pointerDown(e) {
    if ((e.button !== 0 && e.button !== 2) || this.p) return;
    e.preventDefault();
    const hit = this.hitAt(e.clientX, e.clientY), g = this.guiPos(e);
    const outside = !hit && (g.x < 0 || g.x > L.PANEL_W || g.y < 0 || g.y > this.lay.h);
    const p = this.p = { id: e.pointerId, el: hit, k: hit ? hit.dataset.k : null, i: hit ? Number(hit.dataset.i) : 0, outside,
      x0: e.clientX, y0: e.clientY, moved: false, right: e.button === 2, mouse: e.pointerType === "mouse", long: false, timer: 0 };
    try { this.root.setPointerCapture(e.pointerId); } catch (err) { /* tanpa capture */ }
    this.moveHeld(e);
    this.hover(hit);
    if (!p.mouse && (p.k === "c" || p.k === "inv")) {   // sentuh: tahan diam = klik kanan
      p.timer = setTimeout(() => {
        p.timer = 0;
        if (this.p !== p || p.moved) return;
        p.long = true;
        this.slotClick(p.k, p.i, { right: true });
      }, LONG_MS);
    }
  }

  pointerMove(e) {
    this.moveHeld(e);
    const p = this.p;
    if (!p) {
      if (e.pointerType === "mouse") this.hover(this.hitAt(e.clientX, e.clientY));
      return;
    }
    if (e.pointerId !== p.id) return;
    if (!p.moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > TAP_SLOP) { p.moved = true; this.cancelPress(); }
    if (p.moved && this.menu.empty) this.hover(this.hitAt(e.clientX, e.clientY));   // tangan kosong: tooltip mengikuti jari
  }

  pointerUp(e) {
    const p = this.p;
    if (!p || e.pointerId !== p.id) return;
    this.cancelPress();
    this.p = null;
    try { this.root.releasePointerCapture(e.pointerId); } catch (err) { /* sudah lepas */ }
    this.hover(p.mouse ? this.hitAt(e.clientX, e.clientY) : null);
    if (p.long || p.moved) return;                     // tahan = sudah ditangani; geser = hanya tooltip
    if (p.outside) { if (!this.menu.empty) this.dropHeld(); return; }
    if (!p.k || !p.el || !p.el.isConnected) return;
    const r = p.el.getBoundingClientRect();            // jari diangkat di luar elemen = batal
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    if (p.k === "close") { this.close(); return; }
    this.slotClick(p.k, p.i, { right: p.right, shift: e.shiftKey, touch: !p.mouse });
  }

  // Klik pada slot (k = "c" | "inv"). Shift atau ketuk 2x (sentuh) = pindah cepat.
  slotClick(k, i, o) {
    const m = this.menu;
    if (o.shift) m.quickMove(k, i);
    else if (!o.right && o.touch && this.dbl.hit(k + ":" + i)) {
      if (!m.empty) m.click(k, i, false);               // ketukan pertama tadi mengambilnya: taruh kembali, lalu pindahkan
      m.quickMove(k, i);
    } else m.click(k, i, !!o.right);
    this.refresh();
  }

  keyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !this.menu) return;
    const d = /^Digit([1-9])$/.exec(e.code);
    const el = this.hoverEl;
    if (!d || !el || (el.dataset.k !== "c" && el.dataset.k !== "inv") || !this.menu.empty) return;
    e.preventDefault();
    this.menu.hotbarSwap(el.dataset.k, Number(el.dataset.i), Number(d[1]) - 1);
    this.refresh();
  }

  dropHeld() {
    const m = this.menu;
    if (m.empty) return;
    dropStack(this.ctx, m.cid, m.cn);
    m.clearCursor();
    this.refresh();
  }

  // ---------- sorotan + tooltip ----------
  hover(el) {
    if (el === this.hoverEl) return;
    if (this.hoverEl && this.hoverEl._sv) this.hoverEl._sv.highlight(false);
    this.hoverEl = el;
    if (el && el._sv) el._sv.highlight(true);
    this.updateTip();
  }

  // Isi tooltip item: nama (putih) + nama tab kreatifnya bila ada (biru), seperti layar inventory
  labelFor(el) {
    const k = el.dataset.k, i = Number(el.dataset.i), m = this.menu;
    if (k === "close") return "Close";
    if ((k !== "c" && k !== "inv") || m.n(k, i) <= 0) return null;
    const id = m.id(k, i), rows = [{ text: ItemCatalog.nameOf(id), color: "white" }];
    const t = CreativeTabs.list().find(d => d.id === ItemCatalog.tabIdOf(id));
    if (t) rows.push({ text: t.title, color: "blue" });
    return rows;
  }

  updateTip() {
    const el = this.hoverEl, text = el && this.menu.empty ? this.labelFor(el) : null;
    if (!text) { this.tip.hide(); return; }
    const l = this.last, x = l ? l.x + 8 : (el._gx || 0), y = l ? l.y + 8 : (el._gy || 0);
    this.tip.show(text, x + 12, y - 12, this.bounds);
  }

  dispose() {
    const r = this.root;
    if (this.menu) {
      r.removeEventListener("pointerdown", this.onDown);
      r.removeEventListener("pointermove", this.onMove);
      r.removeEventListener("pointerup", this.onUp);
      r.removeEventListener("pointercancel", this.onCancel);
      r.removeEventListener("contextmenu", this.onMenu);
      window.removeEventListener("keydown", this.onKey);
      this.hover(null);
      for (let i = 0; i < this.slots.length; i++) this.slots[i].dispose();
      this.held.dispose();
      this.tip.dispose();
    }
    this.slots = [];
    this.held = this.tip = this.panel = this.menu = this.chest = this.img = null;
    super.dispose();
  }
}
