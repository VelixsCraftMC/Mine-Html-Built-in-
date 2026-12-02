import { Viewport } from "../../core/platform/viewport.js";
import { classifyGpu } from "../../core/platform/gpu-profile.js";

export class WebGLContext {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;display:block;";
    document.body.appendChild(this.canvas);

    const opts = {
      alpha: false,
      antialias: false,
      depth: true,
      stencil: false,   // stencil tidak dipakai: buffer depth 24-bit saja, hemat memori dan bandwidth GPU seluler
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    };

    this.gl = this.canvas.getContext("webgl2", opts);
    if (!this.gl) {
      throw new Error("WebGL2 tidak didukung pada perangkat ini.");
    }

    this.gpu = classifyGpu(this.gl);   // kelas GPU (low/mid/high): menentukan batas dpr dan default video
    this.dprCap = this.gpu.dprCap;      // batas pixel density (bisa diganti Video Settings)
    this.userScale = 1;                 // Render Resolution pemain (0.5-1)
    this.renderScale = 1; // pengali resolusi render (diatur PerfGovernor); 1 = penuh
    this.boundResize = this.resize.bind(this);
    window.addEventListener("resize", this.boundResize, { passive: true });
    window.addEventListener("orientationchange", this.boundResize, { passive: true });
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap) * this.renderScale * this.userScale; // batas dpr menurut kelas GPU (low 1.5, mid/high 2)
    const cw = Viewport.width(), ch = Viewport.height(); // stabil: tidak ikut mengecil saat papan ketik muncul
    const w = Math.max(1, Math.floor(cw * dpr));
    const h = Math.max(1, Math.floor(ch * dpr));
    this.canvas.style.width = cw + "px";
    this.canvas.style.height = ch + "px";

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  // Video Settings: batas dpr dan Render Resolution pemain
  setQuality(dprCap, userScale) {
    this.dprCap = dprCap > 0 ? dprCap : this.gpu.dprCap;
    this.userScale = Math.max(0.5, Math.min(1, userScale || 1));
    this.resize();
  }

  // Ubah resolusi render tanpa mengubah ukuran tampilan canvas (CSS tetap, buffer lebih kecil/besar)
  setRenderScale(s) {
    if (s === this.renderScale) return;
    this.renderScale = s;
    this.resize();
  }

  getGL() {
    return this.gl;
  }

  getAspect() {
    return this.canvas.width / (this.canvas.height || 1);
  }

  dispose() {
    window.removeEventListener("resize", this.boundResize);
    window.removeEventListener("orientationchange", this.boundResize);
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.gl = null;
    this.canvas = null;
  }
}