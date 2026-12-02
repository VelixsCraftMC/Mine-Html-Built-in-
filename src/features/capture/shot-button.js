import { Button } from "../../screens/hud/widgets/button.js";
import { Viewport } from "../../core/platform/viewport.js";
import { hasTouch } from "../../core/platform/device-guard.js";

const SIZE = 32, MARGIN = 6;

// Tombol F2 kecil di pojok kanan atas untuk layar sentuh saat ada screen selain HUD (inventory, container, menu): tombol F2 milik HUD
// tertutup screen itu, padahal screenshot harus bisa diambil di screen mana pun. Tidak muncul di komputer (pakai tombol F2), di layar
// HUD (tombol F2 HUD yang dipakai) dan di chat, serta hilang bila F2 dinonaktifkan di Controls. Tidak ikut tergambar di screenshot (nocap).
export class ShotButton {
  constructor(ctx) {
    this.w = 0;
    this.btn = hasTouch() ? new Button(document.body, ctx, {
      icon: "f2", pressedIcon: false, hitPadPx: 4, nocap: true,
      onDown: c => c.shot.request(),
      isVisible: c => this.wanted(c)
    }) : null;
  }

  wanted(c) {
    const top = c.screens && c.screens.top;
    return !!top && top.id !== "hud" && top.id !== "chat" && top.id !== "sleep" && c.options.controls.f2Key !== false;
  }

  sync(ctx) {
    const b = this.btn;
    if (!b) return;
    const w = Viewport.width();
    if (w !== this.w) { this.w = w; b.layout({ x: w - SIZE - MARGIN, y: MARGIN, w: SIZE, h: SIZE }); }
    b.sync(ctx);
  }

  dispose() {
    if (this.btn) this.btn.dispose();
    this.btn = null;
  }
}
