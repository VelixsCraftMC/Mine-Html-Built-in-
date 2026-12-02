import { UiScreen, text, button, space } from "../../ui/ui-kit.js";
import { GameFS } from "../../core/storage/game-fs.js";

const COPY = {
  native: ["Game needs access to your storage.", "It will create the folder:", "/storage/emulated/0/minecraft_html/", "mods/   options.json   .cache/"],
  fsa: ["Choose a folder for your game files.", "A folder named minecraft_html will be created inside it:", "minecraft_html/", "mods/   options.json   .cache/"],
  idb: ["This device can't open the game folder directly.", "Files are kept in a virtual folder:", "minecraft_html/", "mods/   options.json   .cache/", "Use the built-in File Manager to browse, edit, rename and delete them."]
};
const DIRT = "assets/textures/block/dirt.png";

// Layar perizinan penyimpanan (pertama kali masuk, atau izin hilang): template UiScreen game (judul, teks, tombol game) di atas latar tanah (dirt) ala
// layar Options Minecraft. Berjalan SEBELUM konteks game ada, jadi memakai ctx mini; tidak lewat ScreenManager.
class StorageGateScreen extends UiScreen {
  constructor(ctx, hooks, onDone) {
    super(ctx, { title: "MineHTML", footer: "none" });
    this.hooks = hooks || {};
    this.onDone = onDone;
    this.options = GameFS.supported();
    this.first = this.options[0];
    this.mode = this.first;
    this.status = "";
    this.busy = false;
    this.chrome.place = () => {};   // tanpa latar menu dalam dunia: latarnya dirt (onResize)
    this.root.style.zIndex = "9999";
    this.render();
  }

  render() {
    const c = COPY[this.mode], items = [text(c[0], { before: 16 }), text(c[1], { before: 4 }), text(c[2], { color: "aqua", before: 6 }), text(c[3], { color: "gray", before: 2 })];
    if (c[4]) items.push(text(c[4], { before: 8 }));
    if (this.status) items.push(text(this.status, { color: "red", before: 8 }));
    items.push(space(10));
    const f = this.first;
    items.push(button({ label: f === "idb" ? "Continue" : f === "fsa" ? "Choose Folder" : "Allow Storage Access", onClick: () => this.grant(f) }));
    if (f !== "idb" && this.options.includes("idb")) items.push(button({ label: "Use Browser Storage", onClick: () => { this.mode = "idb"; this.grant("idb"); } }));
    if (this.mode === "idb" && this.hooks.openFiles) items.push(button({ label: "Open File Manager", onClick: async () => { if (await this.grant("idb", false)) this.hooks.openFiles(); } }));
    this.setBody(items);
  }

  // Minta izin + buat folder game. close false = layar tetap terbuka (mis. untuk membuka File Manager dulu). true bila berhasil.
  async grant(name, close = true) {
    if (this.busy) return false;
    this.busy = true;
    GameFS.use(name);
    let ok = false;
    try { ok = await GameFS.setup(); } catch (err) { console.warn("[GameFS] setup gagal:", err); }
    this.busy = false;
    if (ok) {
      if (close) this.onDone();
      return true;
    }
    this.status = name === "idb" ? "Browser storage is not available." : "Permission denied. Try again or use browser storage.";
    this.render();
    return false;
  }

  onResize(w, h) {
    super.onResize(w, h);
    const s = 32 * this.g.k;   // ubin dirt 2x skala GUI, digelapkan seperti latar menu Minecraft Java
    this.root.style.background = `linear-gradient(rgba(0,0,0,.62),rgba(0,0,0,.62)), url(${DIRT}) 0 0/${s}px ${s}px`;
    this.root.style.imageRendering = "pixelated";
  }
}

function showGate(hooks) {
  return new Promise(resolve => {
    const ctx = { options: { guiScale: 0 }, screens: { close() {}, back() {} } };
    const fit = () => screen.onResize(window.innerWidth, window.innerHeight);
    const screen = new StorageGateScreen(ctx, hooks, () => {
      window.removeEventListener("resize", fit);
      screen.root.style.display = "none";
      setTimeout(() => screen.dispose(), 0);   // jangan membuang DOM di tengah penanganan ketukan tombolnya
      resolve();
    });
    document.body.appendChild(screen.root);
    window.addEventListener("resize", fit);
    fit();
  });
}

// Pastikan folder game siap sebelum apa pun dibaca. Tanpa layar bila izin masih berlaku.
// hooks.openFiles?(): membuka File Manager (jendela mengambang) dari layar ini; dipasang app.js agar core tidak bergantung pada fitur.
export async function ensureStorage(hooks = null) {
  GameFS.init();
  try { if (await GameFS.ready()) return GameFS; } catch (err) { /* tampilkan layar */ }
  await showGate(hooks);
  return GameFS;
}
