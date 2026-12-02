import { Screen, MENU_DIM } from "../../core/screen/screen.js";
import { guiScale } from "../../core/platform/gui-scale.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { MenuButton } from "./menu-button.js";
import { modsButtonLabel } from "../mods/mods-count.js";
import { ACTIONS } from "./menu-actions.js";
import { Tooltip } from "../inventory/tooltip.js";
import { SkinPreview } from "../../features/skin/skin-preview.js";
import { ITEMS, MENU_W, TITLE, TITLE_DY, TOP_DY, DRESS_W, DRESS_GAP, DOLL, DRESS_COMPACT } from "./menu-layout.js";

// Menu jeda "Game Menu" ala Minecraft Java. Dunia berhenti selama menu terbuka (pausesGame di screens/index.js).
// Dibangun dalam PIKSEL PERANGKAT bulat di dalam wadah scale(1/dpr), sama seperti chat, jadi pixel-art tetap tajam.
// Hanya tombol yang punya aksi di menu-actions.js yang aktif; sisanya disabled.
// Di kanan menu ada doll pemain (skin + tipe lengan dari ctx.profile) di atas tombol Dressing Room.
export class PauseScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    this.root.style.pointerEvents = "auto";   // modal: menelan semua sentuhan agar tidak tembus ke dunia/HUD
    this.root.style.touchAction = "none";
    this.root.style.background = MENU_DIM;   // latar gelap yang sama dengan inventory
    this.onTouchMove = e => e.preventDefault();
    this.onMenu = e => e.preventDefault();
    this.root.addEventListener("touchmove", this.onTouchMove, { passive: false });
    this.root.addEventListener("contextmenu", this.onMenu);

    const stage = this.stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;";
    this.root.appendChild(stage);

    const tw = this.titleW = textWidth(TITLE);
    const title = this.title = drawSegs(document.createElement("canvas"), [{ text: TITLE, color: "white" }], tw + 1, 10);
    title.style.cssText = `position:absolute;display:block;${PIXELATED}`;
    stage.appendChild(title);

    this.buttons = [];
    for (let i = 0; i < ITEMS.length; i++) {
      const item = ITEMS[i].id === "mods" ? Object.assign({}, ITEMS[i], { label: modsButtonLabel() }) : ITEMS[i], act = ACTIONS[item.id];
      const btn = new MenuButton(stage, item, !!act, act ? () => act(this.ctx) : null);
      this.buttons.push(btn);
      if (item.id === "dressing") this.dress = { btn, orig: item };
    }
    // Tooltip tombol ikon (muncul saat disentuh/disorot, seperti Minecraft): lapisan berskala k di atas kisi GUI
    const layer = this.tipLayer = document.createElement("div");
    layer.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:30;";
    stage.appendChild(layer);
    this.tip = new Tooltip(layer);
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i], tip = b.item.tip;
      if (!tip) continue;
      const show = e => this.showTip(tip, e), hide = () => this.tip.hide();
      b.el.addEventListener("pointerdown", show);
      b.el.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(e); });
      for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.el.addEventListener(t, hide);
    }
    this.doll = new SkinPreview(stage, ctx.profile, { bare: true, yaw: 14 });
    this.unsub = ctx.profile.onChange(() => this.doll.mark());
  }

  update() {
    this.doll.update();
  }

  // Tooltip di kanan-atas titik sentuh (px GUI, seperti inventory)
  showTip(text, e) {
    const g = this.g;
    if (!g || !this.tip) return;
    const dpr = window.devicePixelRatio || 1;
    this.tip.show(text, (e.clientX * dpr - g.ox0) / g.k + 12, (e.clientY * dpr) / g.k - 12, { minX: 0, maxX: g.gw, minY: 0, maxY: g.gh });
  }

  onResize(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const k = guiScale(w, h, dpr, this.ctx.options.guiScale);   // skala GUI yang sama dengan hotbar
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    let left = Math.floor((gw - MENU_W) / 2);   // menu di tengah, tepat di kisi GUI
    const need = MENU_W + DRESS_GAP + DRESS_W;
    let side = left + need <= gw - 2;           // kolom kanan (doll + tombol) muat di sebelah menu tanpa menggeser?
    if (!side && gw - 4 >= need) { left = gw - 2 - need; side = true; }   // sedikit geser menu ke kiri bila perlu
    const ox = Math.floor((W - gw * k) / 2) + left * k;
    const oy = Math.max(0, (Math.floor(gh / 2) + TOP_DY) * k);
    this.stage.style.transform = `scale(${1 / dpr})`;
    const ox0 = Math.floor((W - gw * k) / 2);
    this.g = { ox0, k, gw, gh };
    this.tipLayer.style.left = ox0 + "px";
    this.tipLayer.style.transform = `scale(${k})`;
    for (let i = 0; i < this.buttons.length; i++) if (this.buttons[i] !== this.dress.btn) this.buttons[i].place(ox, oy, k);
    // Dressing Room: kolom kanan bila muat; kalau tidak, di bawah menu dan doll disembunyikan
    this.dress.btn.item = side ? this.dress.orig : Object.assign({}, this.dress.orig, DRESS_COMPACT);
    this.dress.btn.place(ox, oy, k);
    this.doll.box.style.display = side ? "" : "none";
    if (side) this.doll.place(ox + (MENU_W + DRESS_GAP) * k, oy + (this.dress.orig.y - 4 - DOLL.h) * k, DRESS_W * k, DOLL.h * k, k);
    const t = this.title.style;
    t.left = (ox + Math.floor((MENU_W - this.titleW) / 2) * k) + "px";
    t.top = (oy + TITLE_DY * k) + "px";
    t.width = ((this.titleW + 1) * k) + "px";
    t.height = (10 * k) + "px";
  }

  dispose() {
    if (this.unsub) this.unsub();
    this.doll.dispose();
    this.tip.dispose();
    this.doll = this.dress = this.unsub = this.tip = this.tipLayer = this.g = null;
    this.root.removeEventListener("touchmove", this.onTouchMove);
    this.root.removeEventListener("contextmenu", this.onMenu);
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i].dispose();
    this.buttons = [];
    this.title = null;
    this.stage = null;
    super.dispose();
  }
}
