import { Screen } from "../../core/screen/screen.js";
import { guiScale } from "../../core/platform/gui-scale.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { DeathConfig } from "../../features/death/config.js";
import { MenuButton } from "../pause/menu-button.js";
import { ACTIONS } from "./death-actions.js";
import {
  ITEMS, BTN_W, TITLE, TITLE_SCALE, TITLE_Y, MESSAGE_Y, SCORE_Y, BUTTONS_DY, SCORE_LABEL, BG_TOP, BG_BOTTOM
} from "./death-layout.js";

// Layar "You Died!" ala Minecraft Java: latar merah, judul 2x, pesan kematian, skor, tombol Respawn dan Title Screen.
// Dunia TIDAK berhenti (pausesGame tidak diset), jadi animasi roboh dan asap tetap terlihat di belakang.
// Tombol baru aktif setelah buttonDelayTicks (1 detik). Dibangun dalam piksel perangkat bulat seperti menu jeda.
export class DeathScreen extends Screen {
  constructor(ctx, params) {
    super(ctx);
    const p = params || {};
    this.root.style.pointerEvents = "auto";   // modal: menelan semua sentuhan agar tidak tembus ke dunia/HUD
    this.root.style.touchAction = "none";
    this.root.style.background = `linear-gradient(${BG_TOP},${BG_BOTTOM})`;
    this.onTouchMove = e => e.preventDefault();
    this.onMenu = e => e.preventDefault();
    this.root.addEventListener("touchmove", this.onTouchMove, { passive: false });
    this.root.addEventListener("contextmenu", this.onMenu);

    const stage = this.stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;";
    this.root.appendChild(stage);

    // Judul, pesan, skor: kanvas teks 1 px kanvas = 1 px GUI (diperbesar kelipatan bulat tanpa anti-alias)
    const line = segs => {
      let w = 0;
      for (let i = 0; i < segs.length; i++) w += textWidth(segs[i].text);
      const cv = drawSegs(document.createElement("canvas"), segs, w + 1, 10);
      cv.style.cssText = `position:absolute;display:block;${PIXELATED}`;
      stage.appendChild(cv);
      return { cv, w };
    };
    this.title = line([{ text: TITLE, color: "white" }]);
    this.msg = line([{ text: p.message || "", color: "white" }]);
    this.score = line([{ text: SCORE_LABEL, color: "white" }, { text: String(p.score | 0), color: "yellow" }]);

    this.ticks = 0;
    this.buttons = [];
    for (let i = 0; i < ITEMS.length; i++) {
      const item = ITEMS[i], act = ACTIONS[item.id];
      // dibuat disabled dulu; update() mengaktifkan yang punya aksi setelah jeda
      const btn = new MenuButton(stage, item, false, act ? () => act(this.ctx) : null);
      this.buttons.push(btn);
    }
  }

  update(dtMs) {
    if (this.ticks >= DeathConfig.buttonDelayTicks) return;
    this.ticks += dtMs / DeathConfig.tickMs;
    if (this.ticks >= DeathConfig.buttonDelayTicks) {
      for (let i = 0; i < this.buttons.length; i++) this.buttons[i].setEnabled(true);
    }
  }

  onResize(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const k = guiScale(w, h, dpr, this.ctx.options.guiScale);   // skala GUI yang sama dengan hotbar dan menu jeda
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    const mx = Math.floor((W - gw * k) / 2);                    // sisa piksel dibagi dua: tetap di kisi GUI
    this.stage.style.transform = `scale(${1 / dpr})`;

    // Judul 2x: x = (gw/2/2 - lebar/2) x 2, y = 30 x 2 (aturan integer Java)
    const t = this.title, ts = t.cv.style, tl = ((gw >> 1) >> 1) - (t.w >> 1);
    ts.left = (mx + tl * TITLE_SCALE * k) + "px";
    ts.top = (TITLE_Y * TITLE_SCALE * k) + "px";
    ts.width = ((t.w + 1) * TITLE_SCALE * k) + "px";
    ts.height = (10 * TITLE_SCALE * k) + "px";

    this.placeLine(this.msg, mx, gw, MESSAGE_Y, k);
    this.placeLine(this.score, mx, gw, SCORE_Y, k);

    const ox = mx + ((gw - BTN_W) >> 1) * k, oy = ((gh >> 2) + BUTTONS_DY) * k;
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i].place(ox, oy, k);
  }

  placeLine(l, mx, gw, y, k) {
    const s = l.cv.style;
    s.left = (mx + ((gw >> 1) - (l.w >> 1)) * k) + "px";
    s.top = (y * k) + "px";
    s.width = ((l.w + 1) * k) + "px";
    s.height = (10 * k) + "px";
  }

  dispose() {
    this.root.removeEventListener("touchmove", this.onTouchMove);
    this.root.removeEventListener("contextmenu", this.onMenu);
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i].dispose();
    this.buttons = [];
    this.title = this.msg = this.score = null;
    this.stage = null;
    super.dispose();
  }
}
