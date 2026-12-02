// DOM tiruan minimal untuk menguji logika UI di Node (tanpa peramban)
export class El {
  constructor(tag) { this.tag = tag; this.style = { cssText: "" }; this.children = []; this.parentNode = null; this.ls = {}; this.width = 300; this.height = 150; this.ctx = null; this.dataset = {}; this.value = ""; this.attrs = {}; }
  setAttribute(k, v) { this.attrs[k] = v; }
  focus() {} blur() {} select() {} setSelectionRange() {} remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach(c => this.appendChild(c)); }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  addEventListener(t, f) { (this.ls[t] ||= []).push(f); }
  removeEventListener(t, f) { const a = this.ls[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  setPointerCapture() {}
  set textContent(v) { this.children = []; }
  getBoundingClientRect() { const t = parseFloat(this.style.top) || 0, l = 0; return { left: l, top: t / (globalThis.window.devicePixelRatio || 1), right: 9999, bottom: 9999 }; }
  getContext() {
    if (this.ctx) return this.ctx;
    const el = this;
    this.ctx = { canvas: el, last: null, imageSmoothingEnabled: true,
      measureText: () => ({ width: 6 * 8 }), fillText() {}, clearRect() {}, fillRect() {}, drawImage() {}, save() {}, restore() {}, translate() {},
      // piksel huruf: hanya baris 1..5 sel, supaya garis bawah (baris 8) bisa dibedakan
      getImageData: (x, y, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let py = 0; py < h; py++) { const row = Math.floor(py / 8); if (row >= 1 && row <= 5) for (let px = 0; px < w; px++) d[(py * w + px) * 4 + 3] = 255; } return { data: d }; },
      putImageData(img) { this.last = img; } };
    return this.ctx;
  }
}
export function install() {
  globalThis.window = { devicePixelRatio: 2, innerWidth: 852, innerHeight: 393, addEventListener() {}, removeEventListener() {} };
  globalThis.document = { createElement: t => new El(t), getElementById: () => null, head: new El("head"), body: new El("body"), addEventListener() {}, removeEventListener() {} };
  globalThis.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
  globalThis.Image = class { set src(v) {} };
}
