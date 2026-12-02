import { Screen } from "../../core/screen/screen.js";
import { Viewport } from "../../core/platform/viewport.js";
import { TouchRing } from "../../core/input/touch-ring.js";
import { ControlRegistry } from "./control-registry.js";
import { HudLayout } from "./hud-layout.js";
import { hasTouch } from "../../core/platform/device-guard.js";
import { createControl } from "./widgets/create-control.js";

// Layar gameplay: menampilkan semua kontrol sentuh (d-pad, lompat, dst.) dan cincin tahan.
// Kontrol berasal dari ControlRegistry; kontrol tambahan saat game berjalan lewat addControl(def).
export class HudScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    this.items = []; // [{ def, control }]
    this.hid = false; // HUD sedang disembunyikan (ctx.hudVis.hidden, tombol/keyboard F1)
    this.ring = new TouchRing(ctx.options.touchCircle, this.root);
    const defs = ControlRegistry.list();
    const touch = this.touch = hasTouch(); // desktop: semua tombol (button/dpad) disembunyikan; keyboard + mouse yang dipakai
    this.mv = ctx.options.controls.moveControl; // dpad | analog | analogFixed
    for (let i = 0; i < defs.length; i++) if ((touch || (defs[i].type || "button") === "custom") && this.modeOk(defs[i])) this.addControl(defs[i], false);
  }

  modeOk(def) { return !def.modes || def.modes.includes(this.mv); }

  // Movement Control berganti (layar Controls): kontrol gerak lama dibuang, yang baru dibuat; tombol lain tetap
  setMove(mv) {
    this.mv = mv;
    if (this.touch) for (const def of ControlRegistry.list()) if (def.modes) { if (this.modeOk(def)) this.addControl(def, false); else this.removeControl(def.id, false); }
    this.relayout();
  }

  // Menambah satu kontrol ke HUD yang sedang tampil (id sama = diganti)
  addControl(def, relayout = true) {
    this.removeControl(def.id, false);
    let control;
    try {
      control = createControl(def, this.root, this.ctx);
    } catch (err) {
      console.error(`[HUD] gagal membuat kontrol "${def.id}":`, err);
      return null;
    }
    this.items.push({ def, control });
    if (this.hid) this.applyHidden();
    if (relayout) this.relayout();
    return control;
  }

  removeControl(id, relayout = true) {
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].def.id !== id) continue;
      this.items[i].control.dispose();
      this.items.splice(i, 1);
      if (relayout) this.relayout();
      return true;
    }
    return false;
  }

  // F1: seluruh HUD disembunyikan lewat visibility di root (anak mewarisi; tak ada yang digambar ulang). Kontrol ber-flag def.stay (tombol F1/F2)
  // diberi visibility:visible sendiri supaya tetap tampil dan bisa disentuh, dalam mode transparan (fade) selama HUD hidden. Elemen anak yang memakai visibility sendiri harus "inherit", bukan "visible".
  applyHidden() {
    this.root.style.visibility = this.hid ? "hidden" : "";
    for (const it of this.items) {
      if (!it.def.stay || !it.control.el) continue;
      it.control.el.style.visibility = this.hid ? "visible" : "";
      if (it.control.fade) it.control.fade(this.hid);   // HUD hidden: tombol F1/F2 masuk mode transparan
    }
  }

  getControl(id) {
    for (let i = 0; i < this.items.length; i++) if (this.items[i].def.id === id) return this.items[i].control;
    return null;
  }

  onResize() {
    this.relayout();
  }

  relayout() {
    const w = Viewport.width(), h = Viewport.height();
    const m = HudLayout.metrics(w, h);
    for (const it of this.items) { // hotbar didaftarkan lebih dulu: tepi kanannya dipakai tombol yang menempel (def.hb)
      const at = it.def.at && it.def.at[this.mv];   // penempatan khusus per mode gerak (mis. tombol jongkok)
      it.control.layout(HudLayout.resolve(at ? { ...it.def, ...at } : it.def, m, w, h));
      if (it.control.rightEdge) m.hb = it.control.rightEdge();
    }
  }

  update() {
    const ctx = this.ctx, items = this.items, c = ctx.options.controls, ml = !!(ctx.profile && ctx.profile.mainLeft);
    if (c.moveControl !== this.mv) this.setMove(c.moveControl);
    const hk = (ml ? 1 : 0) | (c.attackIndicator === "hotbar" ? 2 : 0) | (c.offhandSlot ? 4 : 0);
    if (hk !== this.hk) { this.hk = hk; this.relayout(); } // Main Hand kiri / indikator di hotbar / offhand mati: ruang di samping hotbar berubah, tombol menempel ikut bergeser

    const hid = !!ctx.hudVis && ctx.hudVis.hidden;
    if (hid !== this.hid) { this.hid = hid; this.applyHidden(); }

    for (let i = 0; i < items.length; i++) items[i].control.sync(ctx);
    const a = ctx.action;
    this.ring.update(ctx.options.controls.crosshair ? -1 : a.holdProgress(), a.touchX, a.touchY);   // crosshair aktif = Touch Circle otomatis nonaktif
  }

  dispose() {
    for (let i = 0; i < this.items.length; i++) this.items[i].control.dispose();
    this.items = [];
    this.ring.dispose();
    this.ring = null;
    super.dispose();
  }
}
