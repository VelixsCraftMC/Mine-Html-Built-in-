import { comboOf, isModCode } from "../../features/keybinds/combo.js";

const IGNORE_MS = 250;   // klik yang membuka mode tunggu tidak boleh langsung tertangkap sebagai tombol baru

// Menunggu satu masukan pemain untuk dijadikan kombinasi tombol. start(cb): cb(combo) = tombol/kombinasi/klik mouse baru,
// cb(null) = hapus tombol (Delete / Backspace), cb(undefined) = batal (Esc). Modifier yang ditekan lalu dilepas sendirian
// (mis. Shift) menjadi tombol itu sendiri; modifier + tombol lain menjadi kombinasi (mis. Alt + Q).
// Selama menunggu, kb.capturing = true: DesktopInput tidak menjalankan aksi game dan Esc tidak menutup layar.
export class KeyCapture {
  constructor(kb) {
    this.kb = kb;
    this.cb = null;
    this.mod = null;
    this.t0 = 0;
    this.onKey = e => this.key(e);
    this.onMouse = e => this.mouse(e);
  }

  start(cb) {
    this.stop();
    this.cb = cb;
    this.mod = null;
    this.t0 = performance.now();
    this.kb.capturing = true;
    for (const t of ["keydown", "keyup"]) window.addEventListener(t, this.onKey, true);
    window.addEventListener("mousedown", this.onMouse, true);
  }

  stop() {
    if (!this.cb) return;
    this.cb = null;
    this.kb.capturing = false;
    for (const t of ["keydown", "keyup"]) window.removeEventListener(t, this.onKey, true);
    window.removeEventListener("mousedown", this.onMouse, true);
  }

  finish(v) {
    const cb = this.cb;
    this.stop();
    if (cb) cb(v);
  }

  key(e) {
    if (!this.cb) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "keyup") { if (this.mod === e.code) this.finish(e.code); return; }
    if (e.repeat) return;
    if (e.code === "Escape") this.finish(undefined);
    else if (isModCode(e.code)) this.mod = e.code;
    else if ((e.code === "Delete" || e.code === "Backspace") && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) this.finish(null);
    else this.finish(comboOf(e, e.code));
  }

  mouse(e) {
    if (!this.cb || performance.now() - this.t0 < IGNORE_MS) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.finish(comboOf(e, "Mouse" + e.button));
  }
}
