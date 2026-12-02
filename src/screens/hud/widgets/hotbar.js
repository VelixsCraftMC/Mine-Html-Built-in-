import { Viewport } from "../../../core/platform/viewport.js";
import { guiScale } from "../../../core/platform/gui-scale.js";
import { BlockIcon } from "../../../features/blocks/block-icon.js";
import { ICON_RES } from "../../../features/blocks/entity-item-icon.js";
import { paintIcon } from "../../../features/blocks/icon-fit.js";
import { drawSegs, textWidth, PIXELATED } from "../../../features/chat/pixel-text.js";
import { OFFHAND } from "../../../features/inventory/inventory.js";
import { DoubleTap } from "../../../features/inventory/double-tap.js";
import { GameClock } from "../../../core/clock/game-clock.js";
import { MoveConfig } from "../../../features/movement/config.js";
import { hotbarOff } from "../../../features/cinematic/cinematic-camera.js";

const W = 182, H = 22;          // ukuran hotbar.png (piksel tekstur)
const SLOT_W = 20;
const GAP = 0;                  // hotbar menempel ke dasar layar
const GUI = "assets/gui/";
const PIXEL = PIXELATED;
const COUNT_H = 10;             // tinggi canvas angka (px tekstur)
const OFF_SPRITE = GUI + "sprites/hud/hotbar_offhand_left.png";   // 29 x 24: kotak offhand di kiri hotbar (Main Hand kanan)
const OFF_SPRITE_R = GUI + "sprites/hud/hotbar_offhand_right.png"; // di kanan hotbar (Main Hand kiri)
const OFF_ICON_X = { left: 3, right: 10 };   // posisi ikon dalam sprite offhand (px tekstur), seperti Minecraft
const OFF_W = 29, OFF_H = 24;
const ATK = 18;                              // indikator serang di hotbar (Attack Indicator: Hotbar): sprite 18 x 18
const ATK_X = { right: W + 6, left: -22 };   // posisi x dalam hotbar (px tekstur) seperti Minecraft; sisi Main Hand, jadi tidak bentrok dengan offhand
const ATK_Y = 2;

// Hotbar 9 slot, bawah-tengah dan menempel ke dasar layar. Dibangun dalam piksel tekstur lalu diperbesar kelipatan bulat
// (transform: scale) sehingga pixel-art tetap tajam. Ketuk slot = pilih; ketuk 2x = pilih lalu tukar ke offhand.
// Isi dari ctx.inventory.
export class Hotbar {
  constructor(parent, ctx) {
    this.inv = ctx.inventory;
    this.player = ctx.player;
    this.hidden = false;           // spectator: hotbar tidak tampak (dan tidak bisa disentuh)
    this.hotbarScale = ctx.options.hotbarScale; // option.json: hotbarScale (pengali ukuran hotbar)
    this.ctx = ctx;   // guiScale dibaca langsung dari ctx.options (berubah saat GUI Scale diganti di Debug Options)
    this.version = -1;
    this.dbl = new DoubleTap();
    this.scaleCss = 1; this.centerCss = 0;
    this.topCss = null;             // atas hotbar dari tepi atas layar (CSS px); dipakai riwayat chat HUD
    const root = this.el = document.createElement("div");
    root.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;
      pointer-events:none;z-index:9999;-webkit-tap-highlight-color:transparent;
      background:url('${GUI}sprites/hud/hotbar.png') no-repeat;background-size:100% 100%;${PIXEL}`;
    parent.appendChild(root);

    this.sel = document.createElement("div");
    this.sel.style.cssText = `position:absolute;top:-1px;width:24px;height:23px;pointer-events:none;
      background:url('${GUI}sprites/hud/hotbar_selection.png') no-repeat;background-size:100% 100%;${PIXEL}`;
    root.appendChild(this.sel); // di bawah ikon, seperti Minecraft

    this.slots = [];
    this.onTouch = [];
    for (let i = 0; i < this.inv.size; i++) {
      const slot = document.createElement("div");
      slot.style.cssText = `position:absolute;left:${i * SLOT_W}px;top:0;width:${SLOT_W}px;height:${H}px;
        pointer-events:auto;touch-action:none;`;
      const icon = document.createElement("canvas");
      icon.width = icon.height = ICON_RES;
      icon.style.cssText = `position:absolute;left:3px;top:3px;width:16px;height:16px;image-rendering:auto;display:none;`;
      const count = document.createElement("canvas"); // angka digambar pixel-text (tajam), bukan teks DOM
      count.style.cssText = `position:absolute;top:11px;height:${COUNT_H}px;display:none;pointer-events:none;${PIXEL}`;
      slot.append(icon, count);
      const handler = e => { e.preventDefault(); e.stopPropagation(); this.inv.select(i); if (this.dbl.hit(i)) this.inv.swapOffhand(i); };
      slot.addEventListener("touchstart", handler, { passive: false });
      this.onTouch.push(handler);
      root.appendChild(slot);
      this.slots.push({ slot, icon, count, id: -1, n: -1 });
    }
    this.buildOffhand(root);
    this.buildAttack(root);
  }

  // Indikator serang di samping hotbar (Controls > Attack Indicator: Hotbar): latar 18x18, isi naik dari bawah selama cooldown.
  // Di sisi Main Hand (kanan; kiri bila Main Hand kiri); hilang saat cooldown pulih.
  buildAttack(root) {
    const bg = document.createElement("div"), fill = document.createElement("div");
    bg.style.cssText = `position:absolute;top:${ATK_Y}px;width:${ATK}px;height:${ATK}px;display:none;pointer-events:none;` +
      `background:url('${GUI}sprites/hud/hotbar_attack_indicator_background.png') no-repeat;background-size:100% 100%;${PIXEL}`;
    fill.style.cssText = `position:absolute;left:0;bottom:0;width:${ATK}px;height:0;overflow:hidden;` +
      `background:url('${GUI}sprites/hud/hotbar_attack_indicator_progress.png') 0 100% no-repeat;background-size:${ATK}px ${ATK}px;${PIXEL}`;
    bg.appendChild(fill);
    root.appendChild(bg);
    this.atk = { bg, fill, side: "", step: -1 };
  }

  // f = 0..1 pulihnya serangan (null = sembunyi). Mengisi (int)(f * 19) px dari bawah, seperti Gui.renderHotbar Minecraft.
  paintAttack(f, side) {
    const a = this.atk;
    if (f === null) { if (a.step !== -1) { a.step = -1; a.bg.style.display = "none"; } return; }
    if (side !== a.side) { a.side = side; a.bg.style.left = ATK_X[side] + "px"; }
    const step = Math.min(ATK, Math.floor(f * 19));
    if (a.step === step) return;
    if (a.step === -1) a.bg.style.display = "block";
    a.step = step;
    a.fill.style.height = step + "px";
  }

  // Kotak offhand di kiri hotbar (hotbar_offhand_left), tampil hanya bila tangan kiri membawa sesuatu (seperti Minecraft).
  // Ketuk = lepas dari tangan kiri (kembali ke inventory).
  buildOffhand(root) {
    new Image().src = OFF_SPRITE;                         // dimuat di depan supaya tidak berkedip saat pertama tampil
    new Image().src = OFF_SPRITE_R;
    const slot = document.createElement("div");
    slot.style.cssText = `position:absolute;left:${-OFF_W}px;top:-1px;width:${OFF_W}px;height:${OFF_H}px;display:none;
      pointer-events:auto;touch-action:none;background:url('${OFF_SPRITE}') no-repeat;background-size:100% 100%;${PIXEL}`;
    const icon = document.createElement("canvas");
    icon.width = icon.height = ICON_RES;
    icon.style.cssText = `position:absolute;left:3px;top:4px;width:16px;height:16px;image-rendering:auto;display:none;`;
    const count = document.createElement("canvas");
    count.style.cssText = `position:absolute;top:12px;height:${COUNT_H}px;display:none;pointer-events:none;${PIXEL}`;
    slot.append(icon, count);
    this.offHandler = e => { e.preventDefault(); e.stopPropagation(); this.inv.unequipOffhand(); };
    slot.addEventListener("touchstart", this.offHandler, { passive: false });
    slot.addEventListener("mousedown", this.offHandler);
    root.appendChild(slot);
    this.off = { slot, icon, count, id: -1, n: -1 };
    this.offSide = "left";
  }

  // Main Hand kiri: kotak offhand pindah ke kanan hotbar (hotbar_offhand_right), ikon bergeser ke posisinya
  placeOffhand(side) {
    this.offSide = side;
    const s = this.off.slot.style;
    s.left = (side === "left" ? -OFF_W : W) + "px";
    s.backgroundImage = `url('${side === "left" ? OFF_SPRITE : OFF_SPRITE_R}')`;
    this.off.icon.style.left = OFF_ICON_X[side] + "px";
    this.off.n = -1;   // paksa gambar ulang jumlah (tepi kanan teks ikut bergeser)
  }

  // Gambar isi satu slot (ikon + jumlah); right = tepi kanan teks jumlah (px tekstur)
  paintSlot(s, id, n, right) {
    const fr = n > 0 ? BlockIcon.frame(id) : 0;   // item beranimasi (compass): frame baru = gambar ulang
    if (s.id === id && s.n === n && s.fr === fr) return;
    s.id = id; s.n = n; s.fr = fr;
    const src = n > 0 ? BlockIcon.get(id, fr) : null;
    s.icon.style.display = src ? "block" : "none";
    if (src) paintIcon(s.icon, src);
    s.count.style.display = n > 1 ? "block" : "none";
    if (n > 1) {
      const txt = String(n), tw = textWidth(txt);
      drawSegs(s.count, [{ text: txt, color: "white" }], tw + 1, COUNT_H); // +1 kolom untuk bayangan
      s.count.style.width = (tw + 1) + "px";
      s.count.style.left = (right - tw) + "px"; // tepi kanan teks = tepi kanan slot, seperti Minecraft
    }
  }

  // r = { x, y, w, h } dari HudLayout (dipakai untuk tengah horizontal). Ukuran = skala GUI bulat yang sama dengan menu jeda,
  // jadi hotbar tajam dan sama besar dengan menu. Hotbar berjarak GAP piksel tekstur dari dasar layar.
  layout(r) {
    const dpr = window.devicePixelRatio || 1;
    const s = guiScale(Viewport.width(), Viewport.height(), dpr, this.ctx.options.guiScale) / dpr * this.hotbarScale;
    const left = Math.round((r.x + r.w / 2 - (W * s) / 2) * dpr) / dpr;
    const top = Math.round((Viewport.height() - (H + GAP) * s) * dpr) / dpr; // sedikit di atas dasar layar
    this.el.style.left = left + "px";
    this.el.style.top = top + "px";
    this.topCss = top;
    this.scaleCss = s;                          // CSS px per piksel tekstur hotbar (dipakai nama item di atasnya)
    this.centerCss = left + (W * s) / 2;        // tengah horizontal hotbar (CSS px)
    this.el.style.transform = `scale(${s})`;
  }

  // Jarak tengah hotbar -> tepi kanannya (CSS px), termasuk kotak offhand (Main Hand kiri) atau indikator serang (mode Hotbar); dipakai tombol def.hb
  rightEdge() {
    const c = this.ctx.options.controls, ml = !!(this.ctx.profile && this.ctx.profile.mainLeft);
    let extra = 0;
    if (ml) { if (c.offhandSlot) extra = OFF_W; }                                // kotak offhand di kanan (hanya bila offhand aktif)
    else if (c.attackIndicator === "hotbar") extra = ATK_X.right - W + ATK;      // indikator serang di kanan: tombol menempel bergeser
    return (W / 2 + extra) * this.scaleCss;
  }

  sync() {
    const hide = this.player.spectator || hotbarOff(this.ctx);   // spectator, atau cinematic gaya film dengan Cinematic Hotbar OFF
    if (hide !== this.hidden) {
      this.hidden = hide;
      this.el.style.display = hide ? "none" : "block";
    }
    if (hide) return;
    const opt = this.ctx.options.controls, ml = !!(this.ctx.profile && this.ctx.profile.mainLeft);
    const f = opt.attackIndicator === "hotbar" && !this.player.dead ? Math.min(1, (GameClock.now - this.player.attackAt) / MoveConfig.attackCooldownMs) : 1;
    this.paintAttack(f < 1 ? f : null, ml ? "left" : "right");
    const inv = this.inv, want = this.ctx.profile && this.ctx.profile.mainLeft ? "right" : "left";
    if (want !== this.offSide) { this.placeOffhand(want); this.version = -1; }
    if (inv.version === this.version && !this.anim) return;   // anim: ada item beranimasi di hotbar, cek frame tiap frame
    this.version = inv.version;
    this.sel.style.left = (inv.selected * SLOT_W - 1) + "px";
    let anim = BlockIcon.animated(inv.ids[OFFHAND]) && inv.counts[OFFHAND] > 0;
    for (let i = 0; i < this.slots.length; i++) {
      this.paintSlot(this.slots[i], inv.ids[i], inv.counts[i], SLOT_W);
      if (inv.counts[i] > 0 && BlockIcon.animated(inv.ids[i])) anim = true;
    }
    this.anim = anim;
    const on = opt.offhandSlot && inv.counts[OFFHAND] > 0;   // kotak offhand hanya tampil bila aktif (Controls) dan ada isinya
    this.off.slot.style.display = on ? "block" : "none";
    this.paintSlot(this.off, inv.ids[OFFHAND], inv.counts[OFFHAND], OFF_ICON_X[this.offSide] + 17);
  }

  dispose() {
    this.slots.forEach((s, i) => s.slot.removeEventListener("touchstart", this.onTouch[i]));
    this.off.slot.removeEventListener("touchstart", this.offHandler);
    this.off.slot.removeEventListener("mousedown", this.offHandler);
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.slots = [];
    this.inv = null;
    this.player = null;
    this.el = null;
  }
}
