import { ScreenRegistry } from "../core/screen/screen-registry.js";
import "./hud/controls/index.js";
import { primeMenuAssets } from "./pause/menu-sprites.js";
import { HudScreen } from "./hud/hud-screen.js";

// Daftar screen bawaan. Screen baru: buat folder/file screen-nya, lalu tambahkan satu baris di sini.
// HUD dimuat langsung (selalu dipakai). Screen lain MALAS: modulnya diimpor saat pertama dibutuhkan lalu di-prefetch pelan-pelan
// saat CPU senggang (ScreenManager.preload), jadi start game tidak mengurai ~250 KB kode menu yang belum tentu dibuka.
// lazy(() => import(jalur), NamaKelas, definisi, buat?)  buat(Kelas, ctx, params) bawaan = new Kelas(ctx)
const lazy = (imp, name, def, mk = (C, ctx) => new C(ctx)) => {
  const d = { ...def, load: () => imp().then(m => { d.Cls = m[name]; }), create: (ctx, params) => {
    if (!d.Cls) throw new Error(`screen "${def.id}" belum dimuat`);
    return mk(d.Cls, ctx, params);
  } };
  return d;
};
const withParams = (C, ctx, params) => new C(ctx, params);
const page = key => (C, ctx) => new C(ctx, key);

ScreenRegistry.registerAll([
  { id: "hud", create: ctx => new HudScreen(ctx) },
  lazy(() => import("./chat/chat-screen.js"), "ChatScreen", { id: "chat" }),
  lazy(() => import("./pause/pause-screen.js"), "PauseScreen", { id: "pause", back: "close", pausesGame: true }),
  lazy(() => import("./skin/skin-screen.js"), "SkinScreen", { id: "skin", back: "pause", pausesGame: true }), // Skin Room (dari menu jeda): dunia berhenti
  lazy(() => import("./options/options-screen.js"), "OptionsScreen", { id: "options", back: "pause", pausesGame: true }), // Options (dari menu jeda): dunia berhenti
  lazy(() => import("./controls/controls-screen.js"), "ControlsScreen", { id: "controls", back: "options", pausesGame: true }, withParams), // Controls (dari Options): dunia berhenti
  lazy(() => import("./controls/controls-page-screen.js"), "ControlsPageScreen", { id: "controls-cinematic", back: "controls", pausesGame: true }, page("cinematic")), // Cinematic Camera... (dari Controls)
  lazy(() => import("./controls/controls-page-screen.js"), "ControlsPageScreen", { id: "controls-freecam", back: "controls", pausesGame: true }, page("freecam")), // Free Camera... (dari Controls)
  lazy(() => import("./controls/controls-page-screen.js"), "ControlsPageScreen", { id: "controls-freelock", back: "controls", pausesGame: true }, page("freelock")), // Free Lock... (dari Controls)
  lazy(() => import("./controls/controls-page-screen.js"), "ControlsPageScreen", { id: "controls-zoom", back: "controls", pausesGame: true }, page("zoom")), // Zoom... (dari Controls)
  lazy(() => import("./controls/controls-page-screen.js"), "ControlsPageScreen", { id: "controls-screenshot", back: "controls", pausesGame: true }, page("screenshot")), // Screenshot... (dari Controls)
  lazy(() => import("./keybinds/keybinds-screen.js"), "KeybindsScreen", { id: "keybinds", back: "controls", pausesGame: true }), // Keyboard & Mouse (dari Controls)
  lazy(() => import("./confirm-link/confirm-link-screen.js"), "ConfirmLinkScreen", { id: "confirm-link", back: "pause", pausesGame: true }, withParams), // konfirmasi buka/salin tautan (dari menu jeda)
  lazy(() => import("./skin-options/skin-options-screen.js"), "SkinOptionsScreen", { id: "skin-options", back: "options", pausesGame: true }), // Skin Customisation (dari Options)
  lazy(() => import("./video/video-screen.js"), "VideoScreen", { id: "video", back: "options", pausesGame: true }), // Video Settings (dari Options)
  lazy(() => import("./performance/performance-screen.js"), "PerformanceScreen", { id: "performance", back: "video", pausesGame: true }), // Performance Info (dari Video Settings > GPU & Graphics)
  lazy(() => import("./shaderpacks/shaderpacks-screen.js"), "ShaderPacksScreen", { id: "shaderpacks", back: "video", pausesGame: true }), // Shaders packs... (dari Video Settings > GPU & Graphics)
  lazy(() => import("./inventory/inventory-screen.js"), "InventoryScreen", { id: "inventory", back: "close" }), // tidak pausesGame: dunia tetap berjalan, seperti Minecraft
  lazy(() => import("./container/container-screen.js"), "ContainerScreen", { id: "container", back: "close" }, withParams), // chest: tidak pausesGame
  lazy(() => import("./sleep/sleep-screen.js"), "SleepScreen", { id: "sleep", back: "close" }), // tidur di bed: chat terbuka + Leave Bed, dunia tetap berjalan; ditutup = bangun
  lazy(() => import("./mods/mods-screen.js"), "ModsScreen", { id: "mods", back: "pause", pausesGame: true }), // daftar mod + detail (dari menu jeda)
  lazy(() => import("./files/files-screen.js"), "FilesScreen", { id: "files", back: "mods", pausesGame: true }, withParams), // File Manager (jendela mengambang) untuk folder game: dari layar Mods > Mods Folder, atau /files
  lazy(() => import("./ui-demo/ui-demo-screen.js"), "UiDemoScreen", { id: "ui-demo", back: "close", pausesGame: true }, withParams), // contoh template UI (/uidemo)
  lazy(() => import("./mods/mods-options-screen.js"), "ModsOptionsScreen", { id: "mods-options", back: "mods", pausesGame: true }), // Mod Menu Options (gear di detail Mod Menu)
  lazy(() => import("./debug-options/debug-options-screen.js"), "DebugOptionsScreen", { id: "debug-options", back: "close", pausesGame: true }), // layar Debug Options (tahan F3)
  lazy(() => import("./death/death-screen.js"), "DeathScreen", { id: "death" }, withParams) // tidak pausesGame: animasi mati tetap berjalan di belakang
]);

// Aset menu dipanaskan saat senggang (sprite widget + latar menu), supaya screen pertama yang dibuka tidak berkedip menunggu gambar
const idle = fn => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 300));
idle(() => primeMenuAssets());
