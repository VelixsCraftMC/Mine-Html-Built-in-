import { Icon } from "./icon.js";

// Tombol sentuh dari definisi kontrol (multi-touch aman: tiap tombol melacak jarinya sendiri).
//   onDown/onUp(ctx)  saat jari menyentuh / diangkat
//   isPressed(ctx)    tampilan ditekan mengikuti status game (tanpa ini: selama jari menempel)
//   isVisible(ctx)    false = tombol disembunyikan (jari yang menempel dilepas otomatis)
//   alt + altWhen(ctx) ikon pengganti selama altWhen true (mis. lompat -> naik saat terbang)
export class Button extends Icon {
  constructor(parent, ctx, def) {
    super(parent, def.icon, { pressedIcon: def.pressedIcon, pad: def.hitPadPx });
    this.ctx = ctx; this.def = def; this.id = null;
    if (def.nocap) this.el.dataset.nocap = "1";   // tidak ikut tergambar di screenshot (features/capture/dom-paint.js)
    const el = this.el, end = e => {
      if (this.id !== null && [...e.changedTouches].some(t => t.identifier === this.id)) this.release();
    };
    el.style.pointerEvents = "auto"; el.style.touchAction = "none";
    el.addEventListener("touchstart", e => {
      e.preventDefault(); e.stopPropagation();
      if (this.id === null) { this.id = e.changedTouches[0].identifier; this.hold(true); }
    }, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
  }

  hold(v) {
    const d = this.def, f = v ? d.onDown : d.onUp;
    if (!d.isPressed) this.setPressed(v);
    if (f) f(this.ctx);
  }

  release() { this.id = null; this.hold(false); }
  layout(r) { this.place(r.x, r.y, r.w, r.h); }

  sync(ctx) {
    const d = this.def, vis = !d.isVisible || !!d.isVisible(ctx);
    if (!vis && this.id !== null) this.release();
    this.show(vis);
    if (d.alt) this.setName(d.altWhen(ctx) ? d.alt : d.icon);
    if (d.isPressed) this.setPressed(!!d.isPressed(ctx));
  }

  dispose() { this.ctx = this.def = null; super.dispose(); }
}
