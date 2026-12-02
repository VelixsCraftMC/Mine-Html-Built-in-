const DIR = "assets/control/", keep = new Set();
const ALPHA = ".75", ALPHA_FADED = ".3";   // opacity normal / mode transparan (HUD disembunyikan, tombol F1/F2 yang tetap tampil)
const url = (n, p) => `url('${DIR}${n}${p ? "_pressed" : ""}.png')`;

// Semua ikon kontrol sedikit transparan (opacity .75). Satu ikon pixel-art assets/control/<nama>.png (+ <nama>_pressed.png). Hanya visual.
// pressedIcon=false -> tanpa tekstur tekan (efek mengecil). pad = perluasan area sentuh (px).
export class Icon {
  constructor(parent, name, { pressedIcon = true, pad = 0 } = {}) {
    this.tex = pressedIcon; this.pad = pad; this.name = name; this.on = false; this.vis = true;
    this.preload(name);
    const el = this.el = document.createElement("div");
    el.style.cssText = `position:fixed;box-sizing:border-box;padding:${pad}px;background:${url(name)} no-repeat 0 0/100% 100% content-box;
      image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none;opacity:${ALPHA};-webkit-tap-highlight-color:transparent;z-index:9999;
      ${pressedIcon ? "" : "transition:transform .08s"}`;
    parent.appendChild(el);
  }

  preload(n) { // agar tidak berkedip saat pertama ditekan
    if (this.tex && !keep.has(n)) { keep.add(n); new Image().src = `${DIR}${n}_pressed.png`; }
  }

  place(x, y, w, h = w) {
    const s = this.el.style, p = this.pad;
    s.left = x - p + "px"; s.top = y - p + "px"; s.width = w + 2 * p + "px"; s.height = h + 2 * p + "px";
  }

  paint() {
    this.el.style.backgroundImage = url(this.name, this.tex && this.on);   // tanpa tekstur tekan: nama (alt) tetap bisa berganti
    if (!this.tex) this.el.style.transform = this.on ? "scale(.86)" : "";
  }

  // Mode transparan: ikon dibuat samar tetapi tetap bisa disentuh; opacity inline ikut terbaca screenshot (dom-paint)
  fade(v) { this.el.style.opacity = v ? ALPHA_FADED : ALPHA; }
  setPressed(v) { if (v !== this.on) { this.on = v; this.paint(); } }
  setName(n) { if (n !== this.name) { this.name = n; this.preload(n); this.paint(); } }
  show(v) { if (v !== this.vis) { this.vis = v; this.el.style.display = v ? "" : "none"; } }
  dispose() { this.el.remove(); }
}
