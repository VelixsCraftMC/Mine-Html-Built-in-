import { el, C, FONT } from "./fm-style.js";

const MIN_W = 300, MIN_H = 240;
let topZ = 10000;

// Jendela mengambang: bilah judul (seret untuk memindah), tombol maksimalkan / tutup, pegangan ubah ukuran di sudut kanan-bawah.
// Di layar sempit (ponsel) langsung memenuhi layar. Isi diletakkan di win.body. win.close() memanggil opts.onClose.
export class FmWindow {
  constructor(title, { onClose } = {}) {
    this.onClose = onClose;
    this.max = false;
    this.box = null;
    const r = this.root = el("div", `position:fixed;z-index:${++topZ};display:flex;flex-direction:column;background:${C.bg};color:${C.text};font:13px ${FONT};` +
      `border:1px solid #7a7a7a;box-shadow:0 8px 32px rgba(0,0,0,.45);overflow:hidden;box-sizing:border-box;touch-action:manipulation;user-select:none;-webkit-user-select:none;`);
    r.tabIndex = -1;
    r.dataset.fileManager = "1";
    const bar = this.bar = el("div", `display:flex;align-items:center;height:34px;flex:none;background:#fff;border-bottom:1px solid ${C.line};cursor:default;touch-action:none;`);
    this.titleEl = el("div", "flex:1;padding:0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;", title);
    const btn = (txt, fn, hover) => {
      const b = el("button", `width:46px;height:34px;border:0;background:transparent;color:${C.text};font:14px ${FONT};cursor:pointer;`, txt);
      b.type = "button";
      b.addEventListener("pointerenter", () => { b.style.background = hover; if (hover === C.danger) b.style.color = "#fff"; });
      b.addEventListener("pointerleave", () => { b.style.background = "transparent"; b.style.color = C.text; });
      b.addEventListener("pointerdown", e => e.stopPropagation());
      b.addEventListener("click", fn);
      return b;
    };
    bar.append(this.titleEl, btn("\u25A1", () => this.toggleMax(), "#e5e5e5"), btn("\u2715", () => this.close(), C.danger));
    this.body = el("div", "flex:1;min-height:0;display:flex;flex-direction:column;position:relative;");
    const grip = this.grip = el("div", "position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none;z-index:5;");
    grip.appendChild(el("div", `position:absolute;right:3px;bottom:3px;width:9px;height:9px;border-right:2px solid ${C.dim};border-bottom:2px solid ${C.dim};`));
    r.append(bar, this.body, grip);
    r.addEventListener("pointerdown", () => { r.style.zIndex = String(++topZ); });
    this.drag(bar, (dx, dy, s) => this.place(s.x + dx, s.y + dy, s.w, s.h), () => !this.max);
    this.drag(grip, (dx, dy, s) => this.place(s.x, s.y, s.w + dx, s.h + dy), () => !this.max);
    bar.addEventListener("dblclick", () => this.toggleMax());
    this.onResize = () => (this.max ? this.fill() : this.place(this.box.x, this.box.y, this.box.w, this.box.h));
    window.addEventListener("resize", this.onResize);
    document.body.appendChild(r);
    const vw = window.innerWidth, vh = window.innerHeight;
    if (vw < 640 || vh < 460) { this.max = true; this.box = { x: 8, y: 8, w: vw - 16, h: vh - 16 }; this.fill(); }
    else { const w = Math.min(880, vw - 40), h = Math.min(580, vh - 40); this.place((vw - w) / 2, (vh - h) / 2, w, h); }
  }

  setTitle(t) { this.titleEl.textContent = t; }

  place(x, y, w, h) {
    const vw = window.innerWidth, vh = window.innerHeight;
    w = Math.max(MIN_W, Math.min(w, vw)); h = Math.max(MIN_H, Math.min(h, vh));
    x = Math.max(-w + 80, Math.min(x, vw - 80)); y = Math.max(0, Math.min(y, vh - 34));
    this.box = { x, y, w, h };
    Object.assign(this.root.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
  }

  fill() { Object.assign(this.root.style, { left: "0", top: "0", width: window.innerWidth + "px", height: window.innerHeight + "px" }); }

  toggleMax() {
    this.max = !this.max;
    if (this.max) this.fill(); else this.place(this.box.x, this.box.y, this.box.w, this.box.h);
    this.root.dispatchEvent(new Event("fm-resize"));
  }

  drag(handle, move, allowed) {
    handle.addEventListener("pointerdown", e => {
      if (e.button > 0 || !allowed()) return;
      const start = { px: e.clientX, py: e.clientY, s: Object.assign({}, this.box) };
      handle.setPointerCapture(e.pointerId);
      const mv = ev => { move(ev.clientX - start.px, ev.clientY - start.py, start.s); this.root.dispatchEvent(new Event("fm-resize")); };
      const up = () => { handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up); };
      handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
      e.preventDefault();
    });
  }

  close() {
    if (!this.root) return;
    window.removeEventListener("resize", this.onResize);
    this.root.remove();
    this.root = null;
    if (this.onClose) this.onClose();
  }
}
