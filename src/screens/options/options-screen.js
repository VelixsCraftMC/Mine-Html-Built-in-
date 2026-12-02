import { UiScreen, buttonRow } from "../../ui/ui-kit.js";
import { Options } from "../../core/options/options.js";

const FOV = { min: 30, max: 110, normal: 70 };
// Tombol menu Options per baris (kiri | kanan). Tombol yang punya tujuan di LINKS = aktif; sisanya disabled (abu-abu).
const ROWS = [
  [null, "Online..."],
  ["Skin Customisation...", "Music & Sounds..."],
  ["Video Settings...", "Controls..."],
  ["Language...", "Chat Settings..."],
  ["Resource Packs...", "Accessibility Settings..."],
  ["Extra Settings...", "Credits & Attribution..."]
];
const LINKS = { "Skin Customisation...": "skin-options", "Video Settings...": "video", "Controls...": "controls" };

// Layar Options (dari menu jeda), memakai template UiScreen. Aktif: slider FOV (langsung ke kamera + tersimpan), Skin Customisation,
// Video Settings, Controls, Done. Mengaktifkan tombol lain = tambah satu pasangan di LINKS.
export class OptionsScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Options" });
    const fov = {
      min: FOV.min, max: FOV.max, value: () => ctx.options.fov,
      fmt: v => "FOV: " + (v === FOV.normal ? "Normal" : v === FOV.max ? "Quake Pro" : v),
      set: v => { Options.setFov(ctx.options, v); ctx.camera.setFov(v); }
    };
    const cell = name => (LINKS[name] ? { label: name, onClick: () => ctx.screens.replace(LINKS[name]) } : { label: name });
    this.setBody(ROWS.map(r => buttonRow(r.map((n, i) => (n ? cell(n) : fov)))));
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.back() }]);
  }
}
