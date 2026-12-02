import { Screen, MENU_DIM } from "../../core/screen/screen.js";
import { panelScale } from "../../core/platform/gui-scale.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { CreativeTabs } from "../../features/creative/creative-tabs.js";
import "../../features/creative/tabs/index.js";
import { ItemCatalog } from "../../features/creative/item-catalog.js";
import { ItemAnim } from "../../features/items/index.js";
import { Cursor, MAX_STACK } from "../../features/creative/creative-cursor.js";
import { StackOps } from "../../features/inventory/stack-ops.js";
import { OFFHAND } from "../../features/inventory/inventory.js";
import { SlotView } from "./slot-view.js";
import { TabStrip } from "./tab-strip.js";
import { Tooltip } from "./tooltip.js";
import { SearchBox } from "./search-box.js";
import { SpreadDrag } from "./spread-drag.js";
import { dropStack } from "./drop-out.js";
import { InvAssets, TEX, SPR, SPR_TAB } from "./inv-assets.js";
import { drawDoll } from "./player-doll.js";
import * as L from "./panel-layout.js";
import { assetUrl } from "../../core/assets/asset-path.js";

const TAP_SLOP = 10;            // geseran jari (px CSS) di bawah ini dianggap ketukan
const DOUBLE_MS = 320;          // dua ketukan di slot yang sama dalam jeda ini = klik 2x
const Z = "10050";              // di atas seluruh HUD (hotbar HUD memakai z-index 9999)
let lastTab = null;             // tab terakhir dibuka (diingat antar pembukaan, seperti Minecraft)

const div = (css, parent) => {
  const d = document.createElement("div");
  d.style.cssText = css;
  if (parent) parent.appendChild(d);
  return d;
};

// Inventory kreatif ala Minecraft Java (E / tombol di dekat lompat). Tab dari CreativeTabs; dunia tetap berjalan di belakang.
// Model ketuk: ketuk item di kisi = bawa satu tumpukan penuh (64), ketuk slot tas/hotbar = taruh, tukar, atau gabung.
//   Bawa tumpukan lalu seret melewati beberapa slot = sebar merata (spread-drag.js).
//   Klik 2x di slot: ada yang sejenis dan belum penuh = tumpuk jadi satu; tidak ada / sudah penuh = pindah hotbar <-> tas.
//   Tangan kosong + geser jari = tooltip mengikuti jari. Ketuk di luar panel = buang yang dibawa ke dunia (kosong = diabaikan; tutup lewat tombol X).
// Tiap tab dibangun SEKALI lalu hanya ditampilkan/disembunyikan (tidak dibongkar ulang), dan semua gambar dimuat di depan
// (inv-assets.js), jadi pindah tab tidak berkedip. Dibangun dalam px GUI di panel yang diperbesar kelipatan bulat.
export class InventoryScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    const rs = this.root.style;
    rs.pointerEvents = "auto";
    rs.touchAction = "none";
    rs.userSelect = rs.webkitUserSelect = "none";
    rs.background = MENU_DIM;                                // latar gelap yang sama dengan menu jeda
    rs.visibility = "hidden";                                // tampil setelah semua gambar siap (biasanya langsung)

    this.tabs = CreativeTabs.list();
    this.cursor = new Cursor();
    this.def = null;
    this.page = null;         // halaman tab yang tampil
    this.pages = new Map();   // id tab -> halaman (dibangun malas, dipakai ulang)
    this.slots = [];
    this.list = [];
    this.scroll = 0;
    this.query = "";
    this.search = null;
    this.skin = null;
    this.sig = "";
    this.p = null;            // gestur yang sedang berjalan
    this.spread = null;       // SpreadDrag yang sedang berjalan
    this.lastTap = null;      // ketukan terakhir (untuk klik 2x)
    this.hoverEl = null;
    this.last = null;         // posisi pointer terakhir (px GUI, pojok kiri-atas ikon yang dibawa)
    this.k = 1;
    this.bounds = { minX: 0, maxX: L.PANEL_W, minY: 0, maxY: L.PANEL_H };

    const panel = this.panel = div(`position:absolute;left:0;top:0;width:${L.PANEL_W}px;height:${L.PANEL_H}px;` +
      `transform-origin:0 0;${PIXELATED}`, this.root);
    this.bgs = {};            // satu lapis latar per tekstur panel, hanya ditukar tampil/sembunyi
    for (let i = 0; i < this.tabs.length; i++) {
      const name = this.tabs[i].background;
      if (!this.bgs[name]) this.bgs[name] = div(`position:absolute;left:0;top:0;width:${L.PANEL_W}px;height:${L.PANEL_H}px;z-index:1;` +
        `pointer-events:none;display:none;background:url('${assetUrl(TEX + name + ".png")}') 0 0/256px 256px no-repeat;${PIXELATED}`, panel);
    }
    this.strip = new TabStrip(panel, this.tabs);
    this.buildCloseButton(panel);
    this.held = new SlotView(panel, 0, 0, "held", 0);
    this.held.el.style.pointerEvents = "none";
    this.held.el.style.zIndex = "20";
    this.held.el.style.display = "none";
    this.tip = new Tooltip(panel);

    // Boneka memakai skin dan tipe lengan dari profil (skin unggahan atau bawaan); ikut berubah bila diganti di Skin Room
    this.skin = ctx.profile.skinSource;
    this.unsubSkin = ctx.profile.onChange(p => { this.skin = p.skinSource; this.paintDoll(); });
    InvAssets.load(this.tabs).then(() => { if (this.root) this.root.style.visibility = ""; });
    this.bind();
  }

  // Kotak kecil "X" di kanan tab pencarian (sudut kanan atas panel). Dibuat seperti tombol Kirim di chat:
  // latar hitam transparan (chat.opacity) dengan label putih pixel-text. Ketuk = tutup inventory.
  buildCloseButton(panel) {
    const x = L.PANEL_W + L.CLOSE.gap, y = L.TAB_TOP_Y + L.CLOSE.dy, S = L.CLOSE.size;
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
    this.onCancel = () => { this.p = null; this.endSpread(); this.hover(null); this.refresh(); };
    this.onWheel = e => {
      e.preventDefault();
      if (this.def && this.def.kind !== "inventory") this.scrollRows(e.deltaY > 0 ? 1 : -1);
    };
    this.onMenu = e => e.preventDefault();
    const r = this.root;
    r.addEventListener("pointerdown", this.onDown);
    r.addEventListener("pointermove", this.onMove);
    r.addEventListener("pointerup", this.onUp);
    r.addEventListener("pointercancel", this.onCancel);
    r.addEventListener("wheel", this.onWheel, { passive: false });
    r.addEventListener("contextmenu", this.onMenu);
  }

  onShow() {
    this.root.style.zIndex = Z;                              // di atas hotbar HUD
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();   // mouse dilepas (komputer)
    const id = this.tabs.some(t => t.id === lastTab) ? lastTab : (this.tabs[0] && this.tabs[0].id);
    if (id === undefined) this.close();
    else this.setTab(id);
  }

  onHide() {
    this.cursor.clear();                                     // yang dibawa saat menutup dibuang (mode kreatif)
    if (this.search) this.search.blur();
  }

  // ---------- tata letak ----------
  onResize(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const k = this.k = panelScale(W, H, this.ctx.options.guiScale);   // sama besar dengan container chest
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    const left = Math.floor((gw - L.PANEL_W) / 2);
    let top = Math.floor((gh - L.PANEL_H) / 2);
    top = gh - L.BOTTOM_NEED >= L.TOP_NEED ? Math.max(L.TOP_NEED, Math.min(top, gh - L.BOTTOM_NEED)) : L.TOP_NEED;  // tab atas dan bawah tetap terlihat
    const ox = Math.floor((W - gw * k) / 2) + left * k, oy = Math.floor((H - gh * k) / 2) + top * k;   // px perangkat
    const s = this.panel.style;
    s.left = (ox / dpr) + "px";
    s.top = (oy / dpr) + "px";
    s.transform = `scale(${k / dpr})`;
    this.bounds = { minX: -left, maxX: gw - left, minY: -top, maxY: gh - top };
  }

  // ---------- isi tab ----------
  setTab(id) {
    const def = this.tabs.find(t => t.id === id);
    if (!def) return;
    this.hover(null);
    const old = this.page;
    if (old) { old.el.style.display = "none"; if (old.search) old.search.blur(); }
    let pg = this.pages.get(id);
    if (!pg) { pg = this.buildPage(def); this.pages.set(id, pg); }
    this.def = def;
    this.page = pg;
    this.slots = pg.slots;
    this.search = pg.search;
    lastTab = id;
    this.query = "";
    this.scroll = 0;
    if (pg.search) pg.search.reset();
    pg.el.style.display = "block";
    for (const name in this.bgs) this.bgs[name].style.display = name === def.background ? "block" : "none";
    this.strip.select(id);
    this.relist();
    this.sig = "";
    this.refresh();
  }

  buildPage(def) {
    const el = div(`position:absolute;left:0;top:0;width:${L.PANEL_W}px;height:${L.PANEL_H}px;z-index:2;display:none;`, this.panel);
    const pg = { el, slots: [], search: null, dollCv: null, offMark: null, offEmpty: null, thumb: null, thumbOn: null, thumbOff: null, thumbState: null };
    if (def.kind === "inventory") this.buildSurvival(pg);
    else this.buildItems(def, pg);
    return pg;
  }

  label(c, text) {
    const cv = document.createElement("canvas"), tw = textWidth(text);
    drawSegs(cv, [{ text, color: L.TITLE_COLOR }], tw + 1, 10, 0, null, false);   // label container: tanpa bayangan
    cv.style.cssText = `position:absolute;left:${L.TITLE.x}px;top:${L.TITLE.y - 1}px;width:${tw + 1}px;height:10px;pointer-events:none;${PIXELATED}`;
    c.appendChild(cv);
  }

  slotRow(pg, x, y, first, count, kind) {
    for (let i = 0; i < count; i++) pg.slots.push(new SlotView(pg.el, x + i * L.SLOT, y, kind, first + i));
  }

  buildItems(def, pg) {
    const c = pg.el;
    this.label(c, def.title);
    if (def.kind === "search") pg.search = new SearchBox(c, v => { this.query = v; this.scroll = 0; this.relist(); });
    for (let r = 0; r < L.ROWS; r++) this.slotRow(pg, L.GRID.x, L.GRID.y + r * L.SLOT, r * L.COLS, L.COLS, "grid");
    this.slotRow(pg, L.HOTBAR.x, L.HOTBAR.y, 0, L.COLS, "inv");
    const hit = div(`position:absolute;left:${L.SCROLLER.hitX}px;top:${L.SCROLLER.hitY}px;width:${L.SCROLLER.hitW}px;height:${L.SCROLLER.hitH}px;touch-action:none;`, c);
    hit.dataset.k = "scroll";
    const S = L.SCROLLER, face = u => `position:absolute;left:0;top:0;width:100%;height:100%;display:none;background:url('${assetUrl(SPR_TAB + u + ".png")}') 0 0/12px 15px no-repeat;${PIXELATED}`;
    pg.thumb = div(`position:absolute;left:${S.x}px;top:${S.y}px;width:${S.w}px;height:${S.h}px;pointer-events:none;`, c);
    pg.thumbOn = div(face("scroller"), pg.thumb);            // dua lapis, hanya ditukar tampil (tidak ganti gambar)
    pg.thumbOff = div(face("scroller_disabled"), pg.thumb);
  }

  buildSurvival(pg) {
    const c = pg.el;
    for (let i = 0; i < L.ARMOR.length; i++) {                // gambar penanda slot armor / tangan kiri (belum ada itemnya)
      const a = L.ARMOR[i];
      const mark = div(`position:absolute;left:${a.x}px;top:${a.y}px;width:16px;height:16px;pointer-events:none;` +
        `background:url('${assetUrl(SPR + "slot/" + a.icon + ".png")}') 0 0/16px 16px no-repeat;${PIXELATED}`, c);
      if (a.icon === "shield") {                               // slot tangan kiri (offhand): bisa diisi, penandanya hilang bila terisi
        if (this.ctx.options.controls.offhandSlot === false) { mark.style.display = "none"; continue; }   // Controls > Offhand Slot OFF: tanpa slot
        pg.offMark = mark;
        pg.slots.push(new SlotView(c, a.x, a.y, "inv", OFFHAND));
      }
    }
    const doll = pg.dollCv = document.createElement("canvas");
    doll.style.cssText = `position:absolute;left:${L.DOLL.x}px;top:${L.DOLL.y}px;width:${L.DOLL.w}px;height:${L.DOLL.h}px;pointer-events:none;${PIXELATED}`;
    c.appendChild(doll);
    if (this.skin) drawDoll(doll, this.skin, this.ctx.profile.slim);                 // halaman ini belum terdaftar di this.pages, gambar langsung
    for (let r = 0; r < 3; r++) this.slotRow(pg, L.MAIN.x, L.MAIN.y + r * L.SLOT, 9 + r * L.COLS, L.COLS, "inv");
    this.slotRow(pg, L.HOTBAR.x, L.HOTBAR.y, 0, L.COLS, "inv");
    const del = div(`position:absolute;left:${L.DELETE.x - 1}px;top:${L.DELETE.y - 1}px;width:18px;height:18px;touch-action:none;`, c);
    del.dataset.k = "del"; del.dataset.i = "0"; del._gx = L.DELETE.x - 1; del._gy = L.DELETE.y - 1;
  }

  paintDoll() {
    if (!this.skin) return;
    this.pages.forEach(pg => { if (pg.dollCv) drawDoll(pg.dollCv, this.skin, this.ctx.profile.slim); });
  }

  relist() {
    this.list = this.def && this.def.items ? this.def.items(this.query) : [];
    this.setScroll(this.scroll);
    this.sig = "";
  }

  // ---------- scroll ----------
  maxStart() { return Math.max(0, Math.ceil(this.list.length / L.COLS) - L.ROWS); }
  start() { return Math.round(this.scroll * this.maxStart()); }
  setScroll(v) { this.scroll = Math.min(1, Math.max(0, v)); }
  scrollRows(n) { const m = this.maxStart(); if (m > 0) this.setScroll(this.scroll + n / m); }

  // ---------- tampilan ----------
  refresh() {
    const inv = this.ctx.inventory, cur = this.cursor, st = this.start(), d = this.def, pg = this.page;
    const sp = this.spread && this.spread.active ? this.spread : null;     // pratinjau sebar (belum diterapkan)
    const sig = `${inv.version}|${cur.version}|${st}|${this.scroll}|${this.list.length}|${d ? d.id : ""}|${sp ? sp.version : 0}|${ItemAnim.sig()}`;
    if (sig === this.sig) return;
    this.sig = sig;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.kind === "grid") {
        const id = this.list[st * L.COLS + s.index];
        s.set(id || 0, id ? 1 : 0);
      } else {
        const put = sp ? sp.put.get(s.index) : undefined;
        if (put !== undefined) s.set(sp.id, put);
        else s.set(inv.ids[s.index], inv.counts[s.index]);
      }
    }
    const hn = sp ? sp.left : cur.n;                       // yang di tangan = sisa setelah dibagi
    this.held.set(cur.id, hn);
    this.held.el.style.display = hn > 0 ? "block" : "none";
    if (hn > 0 && this.last) this.held.moveTo(this.last.x, this.last.y);
    if (pg && pg.offMark) {
      const empty = inv.counts[OFFHAND] === 0;
      if (pg.offEmpty !== empty) { pg.offEmpty = empty; pg.offMark.style.display = empty ? "block" : "none"; }
    }
    if (pg && pg.thumb) {
      const on = this.maxStart() > 0;
      pg.thumb.style.top = (L.SCROLLER.y + Math.round((L.SCROLLER.track - 17) * this.scroll)) + "px";
      if (pg.thumbState !== on) {
        pg.thumbState = on;
        pg.thumbOn.style.display = on ? "block" : "none";
        pg.thumbOff.style.display = on ? "none" : "block";
      }
    }
    this.updateTip();
  }

  update() {
    const pl = this.ctx.player;
    if (pl.dead || pl.spectator || pl.noInventory) { this.close(); return; }   // mati / spectator / Survival: tidak ada inventory
    if (this.search) this.search.mirror(performance.now());
    this.strip.tick();   // ikon tab item beranimasi (Search Items = compass)
    this.refresh();
  }

  close() {
    if (this.ctx && this.ctx.screens) this.ctx.screens.close("inventory");
  }

  // ---------- sentuhan / mouse ----------
  guiPos(e) {
    const r = this.panel.getBoundingClientRect(), s = r.width / L.PANEL_W || 1;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s, s, r };
  }

  hitAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const hit = el && el.closest ? el.closest("[data-k]") : null;
    return hit && this.root.contains(hit) ? hit : null;
  }

  // Mencatat posisi jari/mouse terakhir (px GUI) supaya tumpukan yang baru diambil langsung muncul di bawah jari
  moveHeld(e) {
    const g = this.guiPos(e);
    this.last = { x: Math.round(g.x - 8), y: Math.round(g.y - 8) };
    if (this.held.el.style.display !== "none") this.held.moveTo(this.last.x, this.last.y);
    if (this.hoverEl) this.updateTip();                      // tooltip ikut titik sentuh/kursor
  }

  pointerDown(e) {
    if (e.button > 0 || this.p) return;
    const hit = this.hitAt(e.clientX, e.clientY);
    if (hit && hit.dataset.k === "search") return;           // kolom cari: biarkan <input> menerima fokus dan kursor
    e.preventDefault();
    if (this.search) this.search.blur();
    const g = this.guiPos(e);
    const outside = !hit && (g.x < 0 || g.x > L.PANEL_W || g.y < L.TAB_TOP_Y || g.y > L.TAB_BOTTOM_Y + L.TAB_H);
    this.p = { id: e.pointerId, el: hit, k: hit ? hit.dataset.k : null, i: hit ? hit.dataset.i : null, outside,
      x0: e.clientX, y0: e.clientY, moved: false };
    try { this.root.setPointerCapture(e.pointerId); } catch (err) { /* tanpa capture */ }
    this.moveHeld(e);
    if (this.p.k === "scroll") { this.dragScroll(e); return; }
    this.hover(hit);
    if (!this.cursor.empty && this.p.k === "inv") {          // membawa tumpukan + tekan slot = mulai (mungkin) sebar
      this.spread = new SpreadDrag(this.ctx.inventory, this.cursor);
      this.spread.add(Number(this.p.i));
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
    if (!p.moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > TAP_SLOP) p.moved = true;
    if (p.k === "scroll") { this.dragScroll(e); return; }
    if (!p.moved) return;
    const hit = this.hitAt(e.clientX, e.clientY);
    if (this.spread) this.trackSpread(hit);                  // membawa tumpukan: kumpulkan slot yang dilewati
    else if (this.cursor.empty) this.hover(hit);             // tangan kosong: tooltip mengikuti jari saat digeser
  }

  // Slot inv yang dilewati jari ikut disebar; dua slot pertama = mulai menyebar sungguhan
  trackSpread(hit) {
    const sp = this.spread;
    if (!hit || hit.dataset.k !== "inv") return;
    const was = sp.active;
    if (!sp.add(Number(hit.dataset.i))) return;
    if (!was && sp.active) this.hover(null);
    this.markSpread(sp);
    this.refresh();
  }

  markSpread(sp) {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.kind === "inv") s.highlight(sp.slots.indexOf(s.index) >= 0);
    }
  }

  // Batalkan / selesaikan sebar: sorotan slot dibersihkan
  endSpread() {
    const sp = this.spread;
    this.spread = null;
    if (sp && sp.active) {
      for (let i = 0; i < this.slots.length; i++) this.slots[i].highlight(false);
      this.hoverEl = null;
    }
    return sp;
  }

  pointerUp(e) {
    const p = this.p;
    if (!p || e.pointerId !== p.id) return;
    this.p = null;
    try { this.root.releasePointerCapture(e.pointerId); } catch (err) { /* sudah lepas */ }
    const sp = this.endSpread();
    this.hover(e.pointerType === "mouse" ? this.hitAt(e.clientX, e.clientY) : null);
    if (sp && sp.active) { sp.commit(this.cursor); this.refresh(); return; }   // tumpukan dibagi merata ke slot yang dilewati
    if (p.k === "scroll" || (p.moved && !sp)) return;        // menggeser tangan kosong = hanya tooltip, bukan ketukan
    if (p.outside) {                                         // ketuk di luar panel: buang yang dibawa ke dunia; kosong = tidak berbuat apa-apa
      if (!this.cursor.empty) this.dropHeld();               // (menutup hanya lewat tombol X, E, atau Esc)
      return;
    }
    if (!p.k || !p.el || !p.el.isConnected) return;
    const r = p.el.getBoundingClientRect();                  // jari diangkat di luar elemen = batal
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    this.click(p.k, p.i);
  }

  dragScroll(e) {
    if (this.maxStart() <= 0) return;
    const g = this.guiPos(e);
    this.setScroll((g.y - L.SCROLLER.y - 7.5) / (L.SCROLLER.track - 15));   // rumus scroller Minecraft
  }

  // Membuang tumpukan yang dibawa ke dunia (item jatuh di depan pemain)
  dropHeld() {
    const cur = this.cursor;
    if (cur.empty) return;
    dropStack(this.ctx, cur.id, cur.n);
    cur.clear();
    this.refresh();
  }

  click(k, i) {
    const inv = this.ctx.inventory, cur = this.cursor;
    if (k === "tab") { this.setTab(i); return; }
    if (k === "close") { this.close(); return; }
    const now = performance.now(), prev = this.lastTap;
    const dbl = !!prev && prev.k === k && prev.i === i && now - prev.t < DOUBLE_MS;
    this.lastTap = dbl ? null : { k, i, t: now };            // ketukan ketiga bukan klik 2x lagi
    if (dbl && (k === "grid" || k === "inv")) this.doubleClick(k, Number(i));
    else if (k === "grid") {
      if (!cur.empty) cur.clear();
      else {
        const id = this.list[this.start() * L.COLS + Number(i)];
        if (id) cur.set(id, MAX_STACK);
      }
    } else if (k === "inv") cur.clickSlot(inv, Number(i));
    else if (k === "del") cur.clear();
    if (k === "grid" && this.search && (!cur.empty || dbl)) this.search.markAll();   // item diambil dari hasil cari: teks cari ditandai (ketik = ganti, hapus = kosongkan)
    this.refresh();
  }

  // Klik 2x: ada tumpukan sejenis yang belum penuh = kumpulkan jadi satu tumpukan; tidak ada sejenis atau sudah penuh = pindahkan
  // (hotbar <-> tas; item dari kisi masuk ke inventory)
  doubleClick(k, i) {
    const inv = this.ctx.inventory, cur = this.cursor;
    if (cur.empty) {                                         // ketukan pertama tadi menaruh isinya: ambil lagi
      if (k === "grid") { const id = this.list[this.start() * L.COLS + i]; if (id) cur.set(id, MAX_STACK); }
      else cur.clickSlot(inv, i);
    }
    if (cur.empty) return;
    if (cur.n < MAX_STACK && StackOps.hasAny(inv, cur.id)) { StackOps.gather(inv, cur); return; }
    const id = cur.id, n = cur.n;
    const left = k === "grid" ? inv.add(id, n) : StackOps.quickMove(inv, i, id, n);
    if (k === "inv" && left > 0) {                           // yang tak muat kembali ke slot asal (kosong), kalau tidak tetap di tangan
      if (inv.counts[i] === 0) { inv.set(i, id, left); cur.clear(); } else cur.set(id, left);
    } else cur.clear();
  }

  // ---------- sorotan + tooltip ----------
  hover(el) {
    if (el === this.hoverEl) return;
    if (this.hoverEl && this.hoverEl._sv) this.hoverEl._sv.highlight(false);
    this.hoverEl = el;
    if (el && el._sv) el._sv.highlight(true);
    this.updateTip();
  }

  // Isi tooltip: string, atau [{ text, color }]. Item di tas/hotbar/offhand menambah baris biru nama tab kreatifnya (seperti Minecraft);
  // item di kisi tab tidak (tab-nya sudah terlihat).
  labelFor(el) {
    const k = el.dataset.k, i = Number(el.dataset.i), inv = this.ctx.inventory;
    if (k === "tab") { const t = this.tabs.find(d => d.id === el.dataset.i); return t ? t.title : null; }
    if (k === "del") return "Destroy Item";
    if (k === "close") return "Close";
    if (k === "grid") { const id = this.list[this.start() * L.COLS + i]; return id ? ItemCatalog.nameOf(id) : null; }
    if (k === "inv" && inv.counts[i] > 0) {
      const id = inv.ids[i], rows = [{ text: ItemCatalog.nameOf(id), color: "white" }];
      const t = this.tabs.find(d => d.id === ItemCatalog.tabIdOf(id));
      if (t) rows.push({ text: t.title, color: "blue" });
      return rows;
    }
    return null;
  }

  // Tooltip menempel di titik sentuh/kursor (kanan-atas, seperti Minecraft), bukan di pojok elemen
  updateTip() {
    const el = this.hoverEl, text = el && this.cursor.empty ? this.labelFor(el) : null;
    if (!text) { this.tip.hide(); return; }
    const l = this.last, x = l ? l.x + 8 : (el._gx || 0), y = l ? l.y + 8 : (el._gy || 0);
    this.tip.show(text, x + 12, y - 12, this.bounds);
  }

  dispose() {
    const r = this.root;
    r.removeEventListener("pointerdown", this.onDown);
    r.removeEventListener("pointermove", this.onMove);
    r.removeEventListener("pointerup", this.onUp);
    r.removeEventListener("pointercancel", this.onCancel);
    r.removeEventListener("wheel", this.onWheel);
    r.removeEventListener("contextmenu", this.onMenu);
    this.hover(null);
    if (this.unsubSkin) this.unsubSkin();
    this.pages.forEach(pg => {
      for (let i = 0; i < pg.slots.length; i++) pg.slots[i].dispose();
      if (pg.search) pg.search.dispose();
      if (pg.el.parentNode) pg.el.parentNode.removeChild(pg.el);
    });
    this.pages.clear();
    this.slots = [];
    this.strip.dispose();
    this.held.dispose();
    this.tip.dispose();
    this.strip = this.held = this.tip = this.panel = this.page = this.search = this.skin = this.cursor = this.spread = null;
    super.dispose();
  }
}
