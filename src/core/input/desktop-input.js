import { BindDispatch } from "./bind-dispatch.js";

const LOOK_SCALE = 0.75; // mouse lebih halus dari jari: skala pengali geseran

// Kontrol komputer: keyboard + mouse yang mengisi state yang sama dengan HUD sentuh (move, look, touch, inventory).
// Tombol dan kombinasinya diatur pemain (layar Controls > Keyboard & Mouse; ctx.keybinds, daftar aksi di features/keybinds/key-actions.js).
// Bawaan: WASD jalan | Spasi lompat (2x = terbang) | Shift jongkok | R atau tekan W 2x lari | F terbang | klik kiri tahan = hancurkan |
// klik kanan = pasang | klik tengah = pick block | Q buang (Alt+Q seluruh tumpukan) | X tukar tangan | 1-9 slot | F5 perspektif | T / Enter chat | E inventory.
// F3 = layar debug (tahan atau F3+F6 = Debug Options) juga aksi yang bisa diatur. Tetap (tidak bisa diubah): Esc = menu jeda, roda mouse = pilih slot.
// Klik layar = tangkap mouse (pointer lock).
export class DesktopInput {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.held = new Set();   // id aksi hold yang sedang aktif (dibaca dirs())
    this.lastW = -1e9;       // waktu tekan maju terakhir (tekan 2x = lari)
    this.binds = new BindDispatch(this, ctx.keybinds);
    this.on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); this.subs.push([t, type, fn, opt]); };
    this.subs = [];
    this.on(window, "keydown", e => this.keyDown(e));
    this.on(window, "keyup", e => this.binds.up(e.code));
    this.on(window, "blur", () => this.releaseAll());
    this.on(canvas, "mousedown", e => this.mouseDown(e));
    this.on(window, "mouseup", e => this.binds.up("Mouse" + e.button));
    this.on(window, "mousemove", e => this.mouseMove(e));
    this.on(canvas, "wheel", e => this.wheel(e), { passive: false });
    this.on(canvas, "contextmenu", e => e.preventDefault());
    this.on(document, "pointerlockchange", () => this.lockChange());
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  // Input permainan aktif: tidak sedang menu/jeda/chat atau mengetik
  get playing() {
    const s = this.ctx.screens, a = document.activeElement;
    if (!s || s.pausesGame || s.has("chat") || s.has("sleep") || s.has("death") || s.has("inventory") || s.has("container")) return false;
    return !(a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA"));
  }

  typing() {
    const a = document.activeElement;
    return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
  }

  toggleInventory(e) {
    const s = this.ctx.screens, pl = this.ctx.player;
    if (!s) return;
    if (s.has("inventory")) { e.preventDefault(); s.close("inventory"); return; }
    if (s.has("container")) { e.preventDefault(); s.close("container"); return; }
    if (!this.playing || pl.spectator || pl.dead || pl.noInventory) return;
    e.preventDefault();
    s.push("inventory");
    if (this.locked) document.exitPointerLock();
  }

  dirs() {
    const h = this.held;
    this.ctx.move.setDirs(h.has("forward"), h.has("back"), h.has("left"), h.has("right"));
  }

  keyDown(e) {
    if (e.defaultPrevented || this.ctx.keybinds.capturing) return; // sudah ditangani (mis. Enter pengirim chat), atau layar sedang menunggu tombol baru
    this.binds.down(e.code, e);
  }

  mouseDown(e) {
    if (!this.locked) { // klik pertama hanya menangkap mouse
      if (this.playing && this.canvas.requestPointerLock) this.canvas.requestPointerLock();
      return;
    }
    e.preventDefault();
    if (!this.ctx.keybinds.capturing) this.binds.down("Mouse" + e.button, e);
  }

  mouseMove(e) {
    if (!this.locked || !this.playing) return;
    const l = this.ctx.look, o = this.ctx.options.controls, s = LOOK_SCALE * o.mouseSensitivity;
    l.deltaX += e.movementX * s;
    l.deltaY += e.movementY * s * (o.invertMouse ? -1 : 1);
  }

  wheel(e) {
    if (!this.playing) return;
    e.preventDefault();
    if (this.held.has("zoom")) { this.ctx.zoom.wheel(e.deltaY, e.deltaMode); return; } // C + scroll = skala zoom, bukan ganti slot
    if (this.ctx.player.spectator) return; // spectator: tidak ada hotbar
    const inv = this.ctx.inventory, n = inv.size;
    inv.select((inv.selected + (e.deltaY > 0 ? 1 : -1) + n) % n);
  }

  // Mouse dilepas (Esc): buka menu jeda, kecuali dilepas sendiri untuk chat
  lockChange() {
    if (this.locked) return;
    this.releaseAll();
    const s = this.ctx.screens;
    if (s && !s.pausesGame && !s.has("chat") && !s.has("sleep") && !s.has("death") && !s.has("inventory") && !s.has("container")) s.push("pause");
  }

  releaseAll() {
    const c = this.ctx;
    if (c.debug) c.debug.cancelHold();   // kehilangan fokus saat F3 ditahan = batal, bukan F3 pendek
    this.binds.releaseAll();
    c.move.setDirs(false, false, false, false);
    c.touch.releaseMouse();
  }

  dispose() {
    this.subs.forEach(([t, type, fn, opt]) => t.removeEventListener(type, fn, opt));
    this.subs.length = 0;
    this.releaseAll();
    this.canvas = this.ctx = null;
  }
}
