import { UiScreen } from "../../ui/ui-kit.js";
import { pageEntries } from "./controls-entries.js";
import { controlsBody } from "./controls-body.js";

// Layar Controls (Options > Controls...), memakai template UiScreen: judul + isi bergulir + footer (Done).
// Footer di bawah secara bawaan; screens.open("controls", { footer: "top" }) = footer di bawah judul. Isi dari controls-entries.js (entri tanpa page);
// Cinematic Camera..., Free Camera..., Screenshot... membuka halaman sendiri (controls-page-screen.js). Perubahan langsung berlaku dan disimpan
// (Options.saveControls). Editor tata letak HUD masih disabled.
export class ControlsScreen extends UiScreen {
  constructor(ctx, params) {
    super(ctx, { title: "Controls", footer: params && params.footer === "top" ? "top" : "bottom" });
    this.setBody(controlsBody(this, ctx, pageEntries(null)));
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.replace("options") }]);
  }
}
