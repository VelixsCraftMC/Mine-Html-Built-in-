import { Icon } from "./icon.js";
import { Viewport } from "../../../core/platform/viewport.js";
import { MoveConfig as C } from "../../../features/movement/config.js";

const GRID = [["up_left", "up", "up_right"], ["left", 0, "right"], ["down_left", "down", "down_right"]];
const K = 0.3827; // sin 22,5 derajat: batas 8 sektor (4 arah + 4 diagonal)

// D-pad 3x3 dengan satu area sentuh: jari bebas digeser. Arah dihitung dari sudut jari terhadap pusat,
// jadi geseran diagonal memunculkan tombol diagonal (wd/aw/as/sd).
// Diagonal hanya muncul di sisi arah yang disentuh: W -> aw, wd; D -> wd, sd; A -> aw, as; S -> as, sd. Sel tengah = tombol lain (jongkok).
// Lari: tap maju 2x cepat (dalam doubleTapMs), tap kedua ditahan.
export class DPad {
  constructor(parent, ctx) {
    this.ctx = ctx; this.id = null; this.upAt = -1e9; this.x = this.y = 0; this.cell = 1; this.ic = {};
    GRID.forEach((row, gy) => row.forEach((n, gx) => {
      if (!n) return;
      const ic = this.ic[n] = new Icon(parent, n);
      ic.gx = gx; ic.gy = gy; ic.diag = n.includes("_");
      ic.show(!ic.diag); // diagonal tersembunyi sampai jari menyentuh d-pad
    }));
    const z = this.zone = document.createElement("div");
    z.style.cssText = "position:fixed;z-index:9998;touch-action:none;pointer-events:auto";
    parent.appendChild(z);
    const each = (e, f) => { for (const t of e.changedTouches) if (t.identifier === this.id) f(t); };
    z.addEventListener("touchstart", e => {
      e.preventDefault();
      if (this.id === null) { const t = e.changedTouches[0]; this.id = t.identifier; this.apply(t); }
    }, { passive: false });
    z.addEventListener("touchmove", e => { e.preventDefault(); each(e, t => this.apply(t)); }, { passive: false });
    const end = e => each(e, () => { this.id = null; this.set(0, 0, 0, 0); });
    z.addEventListener("touchend", end);
    z.addEventListener("touchcancel", end);
  }

  layout(r) {
    const c = this.cell = r.w / 3, s = this.zone.style;
    this.x = r.x; this.y = r.y;
    s.left = r.x + "px"; s.top = r.y + "px"; s.width = s.height = r.w + "px";
    for (const n in this.ic) { const i = this.ic[n]; i.place(r.x + i.gx * c, r.y + i.gy * c, c); }
  }

  apply(t) {
    const c = this.cell, dx = Viewport.px(t.clientX) - this.x - 1.5 * c, dy = Viewport.py(t.clientY) - this.y - 1.5 * c;
    const r = Math.hypot(dx, dy), on = r > 0.6 * c, k = r * K;
    this.set(on && dy < -k, on && dy > k, on && dx < -k, on && dx > k);
  }

  set(f, b, l, r) {
    const m = this.ctx.move, now = performance.now();
    if (f && !m.forward && now - this.upAt < C.doubleTapMs) m.sprint = true; // tap kedua cepat + ditahan = lari
    if (!f && m.forward) this.upAt = now;
    m.setDirs(f, b, l, r);
    const v = f ? "up" : b ? "down" : "", h = l ? "left" : r ? "right" : "", act = v && h ? v + "_" + h : v || h;
    for (const n in this.ic) {
      const i = this.ic[n];
      i.setPressed(n === act);
      if (i.diag) i.show(!!act && act.split("_").some(c => n.includes(c))); // diagonal muncul di sisi arah yang disentuh
    }
  }

  sync() {}

  dispose() {
    if (this.id !== null) this.set(0, 0, 0, 0);
    this.zone.remove();
    for (const n in this.ic) this.ic[n].dispose();
    this.ctx = null;
  }
}
