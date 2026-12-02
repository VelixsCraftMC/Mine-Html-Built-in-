import { Viewport } from "../../../core/platform/viewport.js";
import { MoveConfig as C } from "../../../features/movement/config.js";

const DIR = "assets/control/", DEAD = 0.12, SENSE = 0.3827;   // DEAD: bagian tengah tanpa gerak; SENSE: batas "maju" untuk lari (sama dengan d-pad)

// Joystick analog: satu area sentuh, besar dorongan = jarak knob dari tengah (jalan pelan..penuh). Tap maju 2x cepat + ditahan = lari.
//   def.fixed = false : area di kiri-bawah layar; joystick muncul tepat di jari dan hilang saat jari diangkat
//   def.fixed = true  : joystick tetap di tempatnya (def.anchor/offset); jari di sekitarnya menggerakkan knob
export class Analog {
  constructor(parent, ctx, def) {
    this.ctx = ctx; this.fixed = !!def.fixed; this.id = null; this.upAt = -1e9;
    this.w = 1; this.hx = this.hy = this.cx = this.cy = 0;   // w: sisi frame; (hx,hy): tengah tetap; (cx,cy): tengah saat disentuh
    const mk = n => {
      const e = document.createElement("div");
      e.style.cssText = `position:fixed;box-sizing:border-box;background:url('${DIR}${n}.png') no-repeat 0 0/100% 100%;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none;opacity:.75;z-index:9999`;
      parent.appendChild(e);
      return e;
    };
    this.frame = mk("joystick_frame"); this.knob = mk("joystick_knob");
    const z = this.zone = document.createElement("div");
    z.style.cssText = "position:fixed;z-index:9998;touch-action:none;pointer-events:auto";
    parent.appendChild(z);
    const each = (e, f) => { for (const t of e.changedTouches) if (t.identifier === this.id) f(t); };
    z.addEventListener("touchstart", e => {
      e.preventDefault();
      if (this.id !== null) return;
      const t = e.changedTouches[0];
      this.id = t.identifier;
      if (!this.fixed) this.moveTo(this.clampX(Viewport.px(t.clientX)), this.clampY(Viewport.py(t.clientY)));   // joystick muncul di jari
      this.show(true); this.apply(t);
    }, { passive: false });
    z.addEventListener("touchmove", e => { e.preventDefault(); each(e, t => this.apply(t)); }, { passive: false });
    const end = e => each(e, () => this.stop());
    z.addEventListener("touchend", end);
    z.addEventListener("touchcancel", end);
    this.show(this.fixed);
  }

  clampX(x) { const h = this.w / 2; return Math.min(Math.max(x, h), Viewport.width() - h); }   // frame tidak keluar layar
  clampY(y) { const h = this.w / 2; return Math.min(Math.max(y, h), Viewport.height() - h); }

  // Pasang frame dengan tengah (x, y) lalu knob di tengahnya
  moveTo(x, y) {
    this.cx = x; this.cy = y;
    const s = this.frame.style, w = this.w;
    s.left = x - w / 2 + "px"; s.top = y - w / 2 + "px"; s.width = s.height = w + "px";
    this.setKnob(0, 0);
  }

  setKnob(x, z) {   // x, z: -1..1; knob bergeser sampai seperempat frame (tetap di dalam frame)
    const k = this.knob.style, w = this.w, q = w / 4, d = window.devicePixelRatio || 1, snap = v => Math.round(v * d) / d;
    k.width = k.height = w / 2 + "px";
    k.left = snap(this.cx - w / 4 + x * q) + "px"; k.top = snap(this.cy - w / 4 - z * q) + "px";
  }

  show(v) { this.frame.style.display = this.knob.style.display = v ? "" : "none"; }

  layout(r) {
    this.w = r.w; this.hx = r.x + r.w / 2; this.hy = r.y + r.w / 2;
    const s = this.zone.style, w = Viewport.width(), h = Viewport.height();
    if (this.fixed) {   // frame + setengah frame di tiap sisi, supaya jempol sedikit meleset tetap mengena
      const g = r.w / 2;
      s.left = r.x - g + "px"; s.top = r.y - g + "px"; s.width = s.height = r.w + 2 * g + "px";
      this.moveTo(this.hx, this.hy);
    } else {            // area kiri-bawah: 42% lebar x 60% tinggi layar (tombol berada di atas area ini)
      s.left = "0px"; s.top = h * 0.4 + "px"; s.width = w * 0.42 + "px"; s.height = h * 0.6 + "px";
      if (this.id === null) this.moveTo(this.hx, this.hy);
    }
  }

  apply(t) {
    const R = this.w / 2, dx = (Viewport.px(t.clientX) - this.cx) / R, dy = (Viewport.py(t.clientY) - this.cy) / R, m = Math.hypot(dx, dy);
    if (m < DEAD) { this.drive(0, 0); this.setKnob(0, 0); return; }
    const k = m > 1 ? 1 / m : 1, x = dx * k, z = -dy * k;
    this.drive(x, z); this.setKnob(x, z);
  }

  drive(x, z) {
    const m = this.ctx.move, now = performance.now(), f = z > SENSE;
    if (f && !m.forward && now - this.upAt < C.doubleTapMs) m.sprint = true;   // tap maju kedua cepat + ditahan = lari
    if (!f && m.forward) this.upAt = now;
    m.setStick(x, z);
  }

  stop() {
    this.id = null;
    this.drive(0, 0);
    this.ctx.move.setDirs(false, false, false, false);
    if (this.fixed) this.moveTo(this.hx, this.hy); else { this.show(false); this.moveTo(this.hx, this.hy); }
  }

  sync() {}

  dispose() {
    if (this.id !== null) this.stop();
    this.zone.remove(); this.frame.remove(); this.knob.remove();
    this.ctx = null;
  }
}
