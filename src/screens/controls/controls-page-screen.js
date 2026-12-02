import { UiScreen } from "../../ui/ui-kit.js";
import { PAGES, pageEntries } from "./controls-entries.js";
import { controlsBody } from "./controls-body.js";

// Halaman terpisah di bawah Controls: Cinematic Camera..., Free Camera..., Screenshot... (PAGES di controls-entries.js).
// Satu kelas untuk semuanya; isinya entri ber-page yang sama. Done = kembali ke Controls. Halaman baru: tambah satu baris di PAGES,
// beri entrinya page: "<id>", lalu daftarkan screen-nya di screens/index.js (id = PAGES[<id>].screen).
export class ControlsPageScreen extends UiScreen {
  constructor(ctx, page) {
    super(ctx, { title: PAGES[page].title, footer: "bottom" });
    this.setBody(controlsBody(this, ctx, pageEntries(page)));
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.replace("controls") }]);
  }
}
