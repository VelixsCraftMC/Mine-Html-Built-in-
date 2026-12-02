import { Viewport } from "../../../core/platform/viewport.js";
import { guiScale } from "../../../core/platform/gui-scale.js";
import { PerspectiveMode } from "../../../features/camera/camera.js";
import { PIXELATED } from "../../../features/chat/pixel-text.js";
import { GameClock } from "../../../core/clock/game-clock.js";
import { MoveConfig } from "../../../features/movement/config.js";
import { AttackBar } from "./crosshair-attack.js";

const SIZE = 15;   // px tekstur: assets/gui/sprites/hud/crosshair.png (Minecraft)
const SRC = "assets/gui/sprites/hud/crosshair.png";
const BLOCKING = ["inventory", "container", "death"];   // layar yang menutupi dunia: titik bidik disembunyikan

// Titik bidik di tengah layar (Gui.renderCrosshair): sprite Minecraft dengan blend "difference" (membalik warna latar,
// seperti blend invert Minecraft). Hanya sudut pandang orang pertama, hilang saat menu/inventory terbuka, pemain mati, atau
// spectator. Nyala/mati dari layar Controls (options.controls.crosshair). Ukuran = kelipatan bulat piksel perangkat (skala GUI).
class Crosshair {
  constructor(parent, ctx) {
    this.ctx = ctx;
    const el = this.el = document.createElement("div");
    el.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:9998;display:none;mix-blend-mode:difference;
      background:url('${SRC}') no-repeat;background-size:100% 100%;${PIXELATED}`;
    parent.appendChild(el);
    this.attack = new AttackBar(parent);
    this.shown = false;
    this.key = "";
  }

  layout() { this.key = ""; }   // ukuran layar berubah: hitung ulang posisi di sync berikutnya

  show(v) {
    if (v === this.shown) return;
    this.shown = v;
    this.el.style.display = v ? "block" : "none";
  }

  place() {
    const w = Viewport.width(), h = Viewport.height(), dpr = window.devicePixelRatio || 1;
    const k = guiScale(w, h, dpr, this.ctx.options.guiScale);
    const key = `${w}|${h}|${dpr}|${k}`;
    if (key === this.key) return;
    this.key = key;
    const W = Math.round(w * dpr), H = Math.round(h * dpr), px = SIZE * k, s = this.el.style;
    s.width = s.height = (px / dpr) + "px";
    s.left = (Math.floor((W - px) / 2) / dpr) + "px";   // tengah tepat di piksel perangkat
    s.top = (Math.floor((H - px) / 2) / dpr) + "px";
    this.attack.place(W / 2, H / 2, k, dpr);
  }

  sync(ctx) {
    const p = ctx.player, s = ctx.screens;
    const on = ctx.options.controls.crosshair && ctx.camera.mode === PerspectiveMode.FIRST_PERSON && !p.dead && !p.spectator &&
      !s.pausesGame && BLOCKING.every(id => !s.has(id));
    if (on) this.place();
    this.show(on);
    // Attack Indicator mode Crosshair (mode Hotbar digambar widgets/hotbar.js): bilah terisi selama cooldown serangan; ikon pedang bila pulih dan membidik entitas (p.aimEntity)
    const f = Math.min(1, (GameClock.now - p.attackAt) / MoveConfig.attackCooldownMs);
    this.attack.set(!on || ctx.options.controls.attackIndicator !== "crosshair" ? null : f < 1 ? Math.floor(f * 17) : p.aimEntity ? -1 : null);
  }

  dispose() {
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.attack.dispose();
    this.el = this.attack = this.ctx = null;
  }
}

export default { id: "crosshair", type: "custom", create: (parent, ctx) => new Crosshair(parent, ctx) };
