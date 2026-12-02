import { Viewport } from "../../../core/platform/viewport.js";
import { guiScale, LINE_H } from "../../../features/chat/chat-config.js";
import { drawSegs, textWidth, PIXELATED } from "../../../features/chat/pixel-text.js";
import { collectLines } from "../../../features/debug/debug-lines.js";
import { readGlInfo } from "../../../features/debug/gl-info.js";

const Z = 20000;      // di atas SEMUA screen (menu jeda 110+, chat 9991-10001) seperti F3 Minecraft Java
const EDGE = 2;       // jarak dari tepi layar (px GUI)
const REFRESH = 100;  // ms antar penyegaran teks
const MIN_REBUILD = 60;     // ms: jarak minimum antar pembangunan ulang teks saat pengaturan berubah beruntun
const ROWS_PER_FRAME = 4;   // baris teks yang digambar ulang per frame; sisanya menyusul di frame berikutnya (tanpa lonjakan)
const AXES_MIN_MS = 33;     // gizmo sumbu digambar ulang paling sering 30x per detik, dan hanya bila arah kamera berubah
const AXIS = [[1, 0, 0, "#ff0000"], [0, 1, 0, "#00ff00"], [0, 0, 1, "#0000ff"]]; // X merah, Y hijau, Z biru (seperti Minecraft)
const AXIS_LEN = 10;  // panjang sumbu (px GUI)

// Gizmo sumbu XYZ dunia di tengah layar: diproyeksikan dari arah pandang kamera (yaw/pitch game, -Z = depan). Tanpa alokasi.
const ORDER = [0, 1, 2];
const depthOf = new Float64Array(3);
function drawAxes(cv, g, cam, k) {
  const S = cv.width, h = S / 2, y = cam.yaw, p = cam.pitch;
  const sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p);
  // proyeksi tiap sumbu dunia (1,0,0)/(0,1,0)/(0,0,1): komponen kanan, atas, dalam
  const rx = [cy, 0, sy], ux = [sy * sp, cp, -cy * sp], fx = [sy * cp, -sp, -cy * cp];
  g.clearRect(0, 0, S, S);
  g.lineWidth = Math.max(1, Math.round(k * 0.75));
  g.lineCap = "butt";
  for (let i = 0; i < 3; i++) { ORDER[i] = i; depthOf[i] = fx[i]; }
  ORDER.sort((m, n) => depthOf[n] - depthOf[m]);   // jauh digambar dulu
  for (let i = 0; i < 3; i++) {
    const a = ORDER[i];
    g.strokeStyle = AXIS[a][3];
    g.beginPath();
    g.moveTo(h, h);
    g.lineTo(h + rx[a] * AXIS_LEN * k, h - ux[a] * AXIS_LEN * k);
    g.stroke();
  }
}

// Satu kolom F3: baris-baris dengan latar abu-abu transparan, dibangun dalam piksel perangkat (wadah scale(1/dpr)).
class Column {
  constructor(parent, right) {
    this.right = right;
    this.el = document.createElement("div");
    this.el.style.cssText = `position:fixed;top:0;${right ? "right" : "left"}:0;transform-origin:${right ? "100%" : "0"} 0;` +
      `pointer-events:none;z-index:${Z};display:none;flex-direction:column;align-items:${right ? "flex-end" : "flex-start"};white-space:pre;contain:layout style;`;
    parent.appendChild(this.el);
    this.rows = []; // { div, cv, text, w, k, empty }
    this.want = null; this.wantK = 1; this.wantBg = "";   // baris yang dituju; digambar bertahap oleh flush()
  }

  place(k, dpr) {
    this.el.style.transform = `scale(${1 / dpr}) translate(${this.right ? -EDGE * k : EDGE * k}px,${EDGE * k}px)`;
  }

  // Menetapkan isi yang dituju; flush() menggambarnya (maks ROWS_PER_FRAME baris per frame)
  set(lines, k, bg) {
    this.want = lines; this.wantK = k; this.wantBg = bg;
    while (this.rows.length > lines.length) this.el.removeChild(this.rows.pop().div);
  }

  get pending() { return this.want !== null; }

  flush() {
    const lines = this.want, k = this.wantK, bg = this.wantBg;
    if (!lines) return;
    let budget = ROWS_PER_FRAME;
    for (let i = 0; i < lines.length; i++) {
      let r = this.rows[i];
      if (!r) {
        const div = document.createElement("div"), cv = document.createElement("canvas");
        div.appendChild(cv);
        this.el.appendChild(div);
        r = this.rows[i] = { div, cv, text: null, k: 0, w: 0, empty: null, bg: "" };
      }
      if (r.text === lines[i] && r.k === k && r.bg === bg) continue;
      if (budget-- <= 0) return;   // anggaran habis: sisanya di frame berikutnya (want tetap)
      const text = lines[i], w = Math.max(1, textWidth(text)), empty = text === "";
      drawSegs(r.cv, [{ text, color: "white" }], w, LINE_H);
      if (w !== r.w || k !== r.k) { r.cv.style.cssText = `display:block;width:${w * k}px;height:${LINE_H * k}px;${PIXELATED}`; r.w = w; }
      if (empty !== r.empty || k !== r.k || bg !== r.bg) r.div.style.cssText = empty ? `height:${LINE_H * k}px;` : `padding:0 ${k}px;background:${bg};`;
      r.text = text; r.k = k; r.empty = empty; r.bg = bg;
    }
    this.want = null;
  }
}

// Layar F3 ala Minecraft Java: kiri = posisi/arah/waktu/blok bidikan, kanan = peramban/layar/GPU.
// Nyala-mati lewat ctx.debug (command /f3 atau tombol F3). Tidak menangkap sentuhan; tampil di atas semua screen.
class DebugOverlay {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.opt = ctx.options.debug;
    this.left = new Column(parent, false);
    this.right = new Column(parent, true);
    this.gl = readGlInfo(ctx.glContext.getGL());
    this.axes = document.createElement("canvas");
    this.axes.style.cssText = `position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:${Z};display:none;`;
    this.axes.style.cssText += "contain:strict;";
    this.axesG = this.axes.getContext("2d");
    this.axYaw = NaN; this.axPitch = NaN; this.axK = 0; this.axT = 0;
    parent.appendChild(this.axes);
    this.k = 1; this.dpr = 1;
    this.fps = { fps: 0, ms: 0 }; this.frames = 0; this.t0 = performance.now(); this.last = this.t0; this.next = 0;
    this.shown = false; this.axesShown = false;
    this.ver = -1; this.built = 0;
    // Tombol F3 / Debug Options sekarang aksi keybinds ("debug", "debugOptions" di features/keybinds/key-actions.js, bisa diubah di
    // Controls > Keyboard & Mouse). Tombol sentuh ada di controls/top-bar.js. Di sini hanya batal-tahan saat jendela kehilangan fokus.
    this.onBlur = () => ctx.debug.cancelHold();
    window.addEventListener("blur", this.onBlur);
  }

  layout() {
    const w = Viewport.width(), h = Viewport.height(), dpr = this.dpr = window.devicePixelRatio || 1;
    this.k = guiScale(w, h, dpr, this.opt.scale, this.ctx.options.guiScale);
    const S = this.axes.width = this.axes.height = Math.round(2 * (AXIS_LEN + 2) * this.k); // sisi gizmo (px perangkat)
    this.axes.style.transform = `scale(${1 / dpr}) translate(${Math.round(w * dpr / 2 - S / 2)}px,${Math.round(h * dpr / 2 - S / 2)}px)`;
    this.axK = 0;   // ukuran canvas berubah: gambar ulang
    this.left.place(this.k, dpr);
    this.right.place(this.k, dpr);
    this.next = 0;
  }

  sync(ctx) {
    const now = performance.now();
    this.frames++;
    if (now - this.t0 >= 500) { // rata-rata fps tiap 0,5 detik
      this.fps = { fps: Math.round(this.frames * 1000 / (now - this.t0)), ms: (now - this.t0) / this.frames };
      this.frames = 0; this.t0 = now;
    }
    const dbg = ctx.debug;
    // Teks tampil bila F3 menyala atau ada entri "Always"; tetap tampil di screen mana pun (termasuk Debug Options, realtime)
    const vis = dbg.active;
    const axes = vis && dbg.visible;
    if (vis !== this.shown) {
      this.shown = vis;
      this.left.el.style.display = this.right.el.style.display = vis ? "flex" : "none";
      this.next = 0;
    }
    if (axes !== this.axesShown) { this.axesShown = axes; this.axes.style.display = axes ? "block" : "none"; }
    if (axes) {   // ikut arah kamera, tapi hanya digambar bila arahnya berubah (maks 30x per detik)
      const c = ctx.camera;
      if ((c.yaw !== this.axYaw || c.pitch !== this.axPitch || this.k !== this.axK) && now - this.axT >= AXES_MIN_MS) {
        this.axYaw = c.yaw; this.axPitch = c.pitch; this.axK = this.k; this.axT = now;
        drawAxes(this.axes, this.axesG, c, this.k);
      }
    }
    // pengaturan berubah: segarkan segera, tapi paling cepat tiap MIN_REBUILD ms (klik beruntun tidak membangun ulang teks tiap frame)
    if (dbg.version !== this.ver) { this.ver = dbg.version; this.next = Math.min(this.next, this.built + MIN_REBUILD); }
    if (vis) { if (this.left.pending) this.left.flush(); if (this.right.pending) this.right.flush(); }
    if (!vis || now < this.next) return;
    this.next = now + REFRESH; this.built = now;
    const bg = `rgba(80,80,80,${this.opt.opacity})`, lines = collectLines(ctx, { fps: this.fps, gl: this.gl });
    this.left.set(lines.left, this.k, bg);
    this.right.set(lines.right, this.k, bg);
    this.left.flush(); this.right.flush();
  }

  dispose() {
    window.removeEventListener("blur", this.onBlur);
    for (const el of [this.left.el, this.right.el, this.axes]) if (el.parentNode) el.parentNode.removeChild(el);
    this.ctx = null;
  }
}

export default {
  id: "debug",
  type: "custom",
  anchor: "top-left",
  size: 1,
  // Dipasang langsung di <body>, bukan di root HUD: root HUD punya z-index 100 (konteks tumpukan sendiri) sehingga
  // apa pun di dalamnya tetap tertutup screen lain (menu jeda, chat). Di body, z-index 20000 menembus semuanya.
  create: (parent, ctx) => new DebugOverlay(document.body, ctx)
};
