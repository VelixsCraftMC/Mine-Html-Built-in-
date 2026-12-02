import { DomPaint } from "./dom-paint.js";
import { ShotButton } from "./shot-button.js";
import { Viewport } from "../../core/platform/viewport.js";

const pad2 = n => String(n).padStart(2, "0");
export const SHOT_SIZES = Object.freeze([360, 480, 720, 1080]);   // sama dengan option-schema (controls.shotSize)

// Nama berkas seperti Minecraft Java: 2026-11-30_05.12.33.png
export function shotName(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}.${pad2(d.getMinutes())}.${pad2(d.getSeconds())}.png`;
}

// Ukuran gambar: sisi terpendek layar = size (360 / 480 / 720 / 1080), sisi lain mengikuti rasio layar. Ukuran tak dikenal = 720.
export function shotDims(vw, vh, size) {
  const s = SHOT_SIZES.includes(size) ? size : 720;
  return vw >= vh ? { w: Math.round(s * vw / vh), h: s } : { w: s, h: Math.round(s * vh / vw) };
}

// Screenshot (F2): menyimpan tampilan layar sebagai PNG lewat unduhan peramban, di screen mana pun (HUD, inventory, container, menu).
// Dunia 3D = salinan kanvas WebGL (beserta filter Brightness), lalu semua screen yang tampil digambar di atasnya oleh DomPaint.
// Controls > Screenshot HUD: Show = HUD ikut tampil, Hide = HUD (root screen "hud") dilewati; Screenshot Size = tinggi gambar.
// request() hanya menandai; grab() dipanggil app tepat SETELAH world.render() di frame yang sama, karena buffer WebGL
// (preserveDrawingBuffer: false) hanya terisi sampai frame itu selesai. Dunia disalin saat itu juga; DOM diambil di frame yang sama.
export class Screenshot {
  constructor(ctx) {
    this.ctx = ctx;
    this.pending = false;
    this.busy = false;     // satu screenshot diproses pada satu waktu (permintaan baru saat sibuk diabaikan)
    this.cv = null;        // kanvas keluaran (dipakai ulang, dikecilkan lagi setelah PNG jadi)
    this.paint = new DomPaint();
    this.button = new ShotButton(ctx);
  }

  request() { if (!this.busy) this.pending = true; }

  // Tiap frame: tombol F2 sentuh untuk screen modal ikut tampil / hilang
  update() { this.button.sync(this.ctx); }

  grab() {
    if (!this.pending) return;
    this.pending = false;
    this.busy = true;
    const c = this.ctx;
    try {
      const o = c.options.controls, vw = Viewport.width(), vh = Viewport.height(), d = shotDims(vw, vh, o.shotSize);
      const src = c.glContext.canvas, cv = this.cv || (this.cv = document.createElement("canvas"));
      cv.width = d.w; cv.height = d.h;
      const g = cv.getContext("2d");
      g.imageSmoothingQuality = "high";
      if (src.style.filter) g.filter = src.style.filter;   // Video Settings > Brightness ada di CSS kanvas dunia
      g.drawImage(src, 0, 0, d.w, d.h);                    // disalin sekarang juga, sebelum frame berikutnya menimpa buffer
      g.filter = "none";
      const hud = c.screens && c.screens.get("hud");
      const roots = c.screens ? c.screens.stack.map(e => e.screen.root) : [];
      if (c.cinematic && c.cinematic.k > 0) roots.unshift(c.cinematic.root);   // black bar film: di bawah semua screen (HUD tetap di atasnya)
      const ops = this.paint.collect(roots, o.shotHud === "hide" && hud ? hud.root : null);
      this.paint.paint(g, ops, d.w / vw).then(() => this.encode(cv), err => this.fail(err));
    } catch (err) {
      this.fail(err);
    }
  }

  encode(cv) {
    try {
      cv.toBlob(blob => {
        cv.width = cv.height = 1;   // lepas memori bitmap
        if (blob) this.save(blob); else this.fail();
      }, "image/png");
    } catch (err) {
      this.fail(err);
    }
  }

  save(blob) {
    const name = shotName(), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    this.busy = false;
    if (this.ctx) this.ctx.chat.system("Saved screenshot as " + name, "white");
  }

  fail(err) {
    if (err) console.error("[Screenshot]", err);
    this.busy = false;
    if (this.ctx) this.ctx.chat.system("Couldn't save screenshot", "red");
  }

  dispose() {
    this.pending = false;
    this.button.dispose();
    this.paint.dispose();
    this.cv = this.ctx = null;
  }
}
