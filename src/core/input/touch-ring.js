const DEFAULT_SIZE = 72; // diameter cincin (px); tebal cincin = size / 12
const STEPS = 48;       // kuantisasi progres: DOM hanya disentuh saat langkah berubah

// Cincin sentuh ala Minecraft Bedrock: muncul di titik jari saat ditahan, terisi searah jarum jam
// sampai penuh (= mulai menghancurkan). Murni visual; progres < 0 menyembunyikannya.
export class TouchRing {
  // opt (option.json touchCircle): { enabled, size }. Objek dibaca langsung tiap frame, jadi layar Controls bisa
  // menyalakan/mematikannya saat game berjalan. Elemen DOM baru dibuat saat pertama kali perlu tampil.
  // parent: elemen tempat cincin dipasang (HudScreen memakai root-nya)
  constructor(opt = {}, parent = document.body) {
    this.opt = opt;
    this.parent = parent;
    this.el = null;
    this.visible = false;
    this.step = -1;
    this.x = NaN;
    this.y = NaN;
    this.size = opt.size || DEFAULT_SIZE;
  }

  build() {
    const size = this.size;
    const thick = Math.round(size / 12);
    const el = document.createElement("div");
    const mask = `radial-gradient(circle farthest-side, transparent ${size / 2 - thick - 1}px, #000 ${size / 2 - thick}px)`;
    el.style.cssText = `position:fixed;left:0;top:0;width:${size}px;height:${size}px;border-radius:50%;
      pointer-events:none;display:none;z-index:9000;will-change:transform;
      -webkit-mask:${mask};mask:${mask};`;
    this.parent.appendChild(el);
    this.el = el;
  }

  update(progress, x, y) {
    if (progress < 0 || this.opt.enabled === false) {
      if (this.visible) { this.el.style.display = "none"; this.visible = false; this.step = -1; }
      return;
    }
    if (!this.el) this.build();
    if (!this.visible) { this.el.style.display = "block"; this.visible = true; }
    if (x !== this.x || y !== this.y) {
      this.x = x; this.y = y;
      this.el.style.transform = `translate(${x - this.size / 2}px,${y - this.size / 2}px)`;
    }
    const step = Math.min(STEPS, Math.round(progress * STEPS));
    if (step !== this.step) {
      this.step = step;
      const deg = (step / STEPS) * 360;
      this.el.style.background = step >= STEPS
        ? "rgba(255,255,255,0.95)"
        : `conic-gradient(rgba(255,255,255,0.95) ${deg}deg, rgba(255,255,255,0.28) 0)`;
    }
  }

  dispose() {
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = null;
  }
}
