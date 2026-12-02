import { Screen, MENU_DIM } from "../../core/screen/screen.js";
import { openFileManager, closeFileManager } from "../../features/filemanager/file-manager.js";
import { markRestart } from "../../cargo/index.js";

// Layar "File Manager": menahan dunia (pausesGame) dan membuka jendela mengambang File Manager (features/filemanager) di atasnya.
// Menutup jendela = menutup layar ini (kembali ke layar sebelumnya). Perubahan di folder mods/ menandai "perlu mulai ulang".
// params: { path? } folder awal.
export class FilesScreen extends Screen {
  constructor(ctx, params) {
    super(ctx);
    this.id = "files";
    this.params = params || {};
    this.root.style.background = MENU_DIM;
    this.root.style.pointerEvents = "auto";
  }

  onShow() {
    this.fm = openFileManager({
      path: this.params.path || "",
      onChange: paths => { if (paths.some(p => p === "mods" || p.startsWith("mods/"))) markRestart(); },
      onClose: () => { this.fm = null; if (this.ctx) this.ctx.screens.back(); }
    });
  }

  onHide() {
    if (this.fm) { const fm = this.fm; this.fm = null; fm.win.onClose = null; closeFileManager(); }
  }
}
