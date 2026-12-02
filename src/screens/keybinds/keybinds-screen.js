import { UiScreen, buttonRow, slider, text } from "../../ui/ui-kit.js";
import { Options } from "../../core/options/options.js";
import { ACTIONS } from "../../features/keybinds/key-actions.js";
import { labelAll } from "../../features/keybinds/combo.js";
import { KeyCapture } from "./keybinds-capture.js";

const HINT = "Tap an action, then press a key, key combo or mouse button. Delete = unbind, Esc = cancel.";   // satu baris petunjuk (bukan tooltip di tiap tombol)

// Layar Keyboard & Mouse (Controls > Keyboard & Mouse...): sensitivitas mouse, Invert Mouse, lalu semua aksi game dengan tombolnya.
// Ketuk sebuah aksi, tekan tombol / kombinasi / klik mouse baru. Tanda (!) = tombol yang sama dipakai aksi lain. Reset = kembali ke bawaan.
// Tersimpan di localStorage (ctx.keybinds). Footer: Done kembali ke Controls, Reset All memulihkan semua.
export class KeybindsScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Keyboard & Mouse", footer: "bottom" });
    const kb = ctx.keybinds, o = ctx.options.controls;
    this.cap = new KeyCapture(kb);
    this.waiting = null;
    const save = () => Options.saveControls(ctx.options);

    const body = [
      text(HINT, { color: "gray", after: 4 }),
      slider({
        min: 10, max: 500,
        value: () => Math.round(o.mouseSensitivity * 100),
        fmt: v => "Mouse Sensitivity: " + (v === 100 ? "Normal" : v + "%"),
        set: v => { o.mouseSensitivity = v / 100; save(); }
      }),
      buttonRow([{
        label: () => "Invert Mouse: " + (o.invertMouse ? "ON" : "OFF"),
        onClick: () => { o.invertMouse = !o.invertMouse; save(); this.refresh(); }
      }], { w: 150 })
    ];
    for (const a of ACTIONS) {
      body.push(buttonRow([
        {
          label: () => a.label + ": " + (this.waiting === a.id ? "> Press a key <" : labelAll(kb.get(a.id)) + (kb.clashes(a.id).length ? " (!)" : "")),
          onClick: () => this.begin(a)
        },
        { label: "Reset", w: 50, enabled: () => !kb.isDefault(a.id), onClick: () => { kb.reset(a.id); this.refresh(); } }
      ]));
    }
    this.setBody(body);
    this.setFooter([
      { label: "Done", onClick: () => ctx.screens.replace("controls") },
      { label: "Reset All", onClick: () => { this.cap.stop(); this.waiting = null; kb.resetAll(); this.refresh(); } }
    ]);
  }

  begin(a) {
    this.waiting = a.id;
    this.refresh();
    this.cap.start(v => {
      this.waiting = null;
      if (v !== undefined) this.ctx.keybinds.set(a.id, v === null ? [] : [v]);
      this.refresh();
    });
  }

  dispose() {
    this.cap.stop();
    this.cap = null;
    super.dispose();
  }
}
