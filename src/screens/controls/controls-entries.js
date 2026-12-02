// Daftar isi layar Controls. Satu objek = satu widget; opsi baru = tambah satu objek di sini (tanpa mengubah layar).
//   Urutan array = urutan di layar, tanpa kategori. Slider selebar baris; toggle/disabled berpasangan kiri-kanan.
//   kind     "slider" | "link" (membuka layar e.screen) | "toggle" (ON/OFF) | "cycle" (daftar values; ketuk = berikutnya, names = teks tiap nilai) |
//            "disabled" (tombol abu-abu tanpa aksi). slider, link, dan entri ber-wide:true selebar baris.
//   get(options) / set(options, v)   membaca / menulis nilai di objek options
//   apply(ctx)  (opsional) terapkan ke game saat nilai berubah
//   locked(options) (opsional) true = toggle dikunci (disabled); text(options) (opsional) = teks tombol pengganti
//   tip / note  tooltip saat ditahan / catatan abu-abu bila disabled. Tooltip HEMAT: hanya untuk opsi yang tidak jelas dari namanya
//               (ukuran game); jangan beri tip pada setiap tombol.
//   page     (opsional) id halaman: entri tampil di layar terpisah (PAGES), bukan di layar Controls utama. Urutan array = urutan di halaman.
//   wide     (opsional) true/false menimpa aturan bawaan (slider dan link selebar baris)
// Semua perubahan otomatis disimpan lewat Options.saveControls. ENTRIES memuat SEMUA entri (utama + semua halaman); pakai pageEntries().
import { ZoomAnims } from "../../features/zoom/zoom-anims.js";

// Halaman terpisah di bawah Controls (satu layar per halaman, screens/index.js: id screen = PAGES[x].screen). Tombol Done kembali ke Controls.
export const PAGES = Object.freeze({
  cinematic: Object.freeze({ title: "Cinematic Camera", screen: "controls-cinematic" }),
  freecam: Object.freeze({ title: "Free Camera", screen: "controls-freecam" }),
  freelock: Object.freeze({ title: "Free Lock", screen: "controls-freelock", wide: true }),   // wide: tautannya selebar baris (jumlah halaman ganjil, supaya tidak ada tombol sendirian di setengah baris)
  screenshot: Object.freeze({ title: "Screenshot", screen: "controls-screenshot" }),
  zoom: Object.freeze({ title: "Zoom", screen: "controls-zoom" })
});

const flag = (id, label, key, tip) => ({
  id, kind: "toggle", label, tip,
  get: o => o.controls[key],
  set: (o, v) => { o.controls[key] = v; }
});

// Tombol F: toggle ON/OFF + apply (dijalankan saat diubah) untuk membereskan keadaan yang tersisa (HUD tersembunyi, layar F3, perspektif)
const rot360 = (id, page) => Object.assign(flag(id, "360 Rotation", "free360", "ON: Free Cam and Free Lock can rotate a full 360 degrees, including looking past straight up or down (the view can turn upside down). Also lets you tilt the camera sideways: twist two fingers on the screen (keys Z / V, B resets). OFF: looking up/down stops at straight up/down and the view stays level. Same setting for both."), { page });

const fkey = (id, label, key, apply) => Object.assign(flag(id, label, key), { apply });

export const ENTRIES = Object.freeze([
  {
    id: "sensitivity", kind: "slider", min: 10, max: 500,   // persen: 100 = normal
    get: o => Math.round(o.cameraSensitivity * 100),
    set: (o, v) => { o.cameraSensitivity = v / 100; },
    apply: ctx => ctx.camera.setSensitivityScale(ctx.options.cameraSensitivity),
    format: v => "Camera Sensitivity: " + (v === 100 ? "Normal" : v + "%")
  },
  {
    id: "moveControl", kind: "cycle", wide: true, label: "Movement Control",
    values: ["dpad", "analog", "analogFixed"], names: { dpad: "D-Pad", analog: "Analog", analogFixed: "Analog Fixed" },
    tip: "D-Pad: 8-way buttons. Analog: a joystick appears under your thumb in the lower-left area. Analog Fixed: a joystick that stays in the corner.",
    get: o => o.controls.moveControl,
    set: (o, v) => { o.controls.moveControl = v; }
  },
  flag("crosshair", "Crosshair", "crosshair", "While ON, the Touch Circle is turned off automatically."),
  {
    id: "attackIndicator", kind: "cycle", label: "Attack Indicator",
    values: ["off", "crosshair", "hotbar"], names: { off: "Off", crosshair: "Crosshair", hotbar: "Hotbar" },
    get: o => o.controls.attackIndicator,
    set: (o, v) => { o.controls.attackIndicator = v; }
  },
  {
    id: "touchCircle", kind: "toggle", label: "Touch Circle",
    note: "Turn Crosshair OFF to use the Touch Circle.",
    get: o => o.touchCircle.enabled,
    set: (o, v) => { o.touchCircle.enabled = v; },
    locked: o => o.controls.crosshair,
    text: o => "Touch Circle: " + (o.controls.crosshair ? "OFF" : o.touchCircle.enabled ? "ON" : "OFF")
  },
  flag("viewBobbing", "View Bobbing", "viewBobbing"),
  flag("pick", "Pick Block", "pickButton"),
  flag("swap", "Swap Hand", "swapButton"),
  flag("drop", "Drop Item", "dropButton"),
  flag("zoom", "Zoom", "zoomButton", "Tap C to zoom, tap again to exit. More zoom settings: Zoom..."),
  Object.assign(flag("actionButtons", "Attack / Interact Buttons", "actionButtons", "Adds an Attack button (hold to break) and an Interact button (tap to place or open) above the jump button."), { wide: true }),
  Object.assign(flag("offhandSlot", "Offhand Slot", "offhandSlot"), {   // OFF: kotak offhand di hotbar, tukar tangan (tombol HUD, X, ketuk 2x slot), dan slot di inventory mati
    apply: ctx => {
      const inv = ctx.inventory, on = ctx.options.controls.offhandSlot;
      inv.offhandEnabled = on;
      if (!on) inv.unequipOffhand();   // isi tangan kiri kembali ke inventory (yang tak muat tersimpan, tampil lagi saat ON)
      inv.version++;                   // hotbar menggambar ulang
    }
  }),
  // F1/F3/F5: OFF = tombol sentuhnya hilang dari HUD dan tombol keyboard-nya tidak berfungsi (key-actions.js: off). F2 ada di halaman Screenshot.
  fkey("f1", "F1 Hide HUD", "f1Key", ctx => { if (!ctx.options.controls.f1Key) ctx.hudVis.set(false); }),
  fkey("f3", "F3 Debug", "f3Key", ctx => { if (!ctx.options.controls.f3Key) { ctx.debug.cancelHold(); ctx.debug.set(false); } }),
  fkey("f5", "F5 Perspective", "f5Key", ctx => { if (!ctx.options.controls.f5Key) ctx.camera.resetPerspective(); }),
  // Link ke halaman terpisah (layar sendiri): pasangan kiri-kanan (wide: false)
  ...Object.keys(PAGES).map(id => ({ id: "page-" + id, kind: "link", wide: PAGES[id].wide === true, label: PAGES[id].title + "...", screen: PAGES[id].screen })),

  // --- Halaman Cinematic Camera (page: "cinematic") ---
  {
    page: "cinematic", id: "cinematicSpeed", kind: "slider", min: 25, max: 300,   // persen: 100 = bawaan
    get: o => Math.round(o.controls.cinematicSpeed * 100),
    set: (o, v) => { o.controls.cinematicSpeed = v / 100; },
    apply: ctx => ctx.cinematic.refresh(),
    format: v => "Cinematic Speed: " + (v === 100 ? "Normal" : v + "%")
  },
  Object.assign(fkey("cinematic", "Cinematic Camera", "cinematicKey", ctx => { if (!ctx.options.controls.cinematicKey) ctx.cinematic.set(false); }), { page: "cinematic" }),
  {
    page: "cinematic", id: "cinematicStyle", kind: "cycle", label: "Cinematic Style", values: ["vanilla", "film"], names: { vanilla: "Vanilla", film: "Film" },
    tip: "Vanilla: smooth camera only, like Minecraft. Film: also adds black bars at the top and bottom. The bars are drawn behind the HUD and never move the controls or hotbar.",
    get: o => o.controls.cinematicStyle,
    set: (o, v) => { o.controls.cinematicStyle = v; }
  },
  Object.assign(flag("cinematicHotbar", "Cinematic Hotbar", "cinematicHotbar"), {   // hanya gaya film: OFF = hotbar, bar Survival, dan nama benda disembunyikan saat cinematic aktif
    page: "cinematic",
    note: "Available in the Film style.",
    locked: o => o.controls.cinematicStyle !== "film"
  }),

  // --- Halaman Free Camera (page: "freecam") ---
  {
    page: "freecam", id: "freecamSpeed", kind: "slider", min: 25, max: 400,   // persen: 100 = kecepatan terbang kreatif
    get: o => Math.round(o.controls.freeCamSpeed * 100),
    set: (o, v) => { o.controls.freeCamSpeed = v / 100; },
    format: v => "Free Cam Speed: " + (v === 100 ? "Normal" : v + "%")
  },
  // Free Cam: OFF = tombol Cam hilang dan F9 tidak berfungsi (kamera bebas dimatikan). Tahan lama tombol Cam = kunci posisi kamera.
  Object.assign(fkey("freecam", "Free Cam", "freeCamKey", ctx => { if (!ctx.options.controls.freeCamKey) ctx.freecam.stop(); }), { page: "freecam" }),
  rot360("freecam360", "freecam"),
  Object.assign(flag("freecamNoclip", "Free Cam Noclip", "freeCamNoclip", "ON: the free camera passes through blocks. OFF: blocks stop the camera."), {
    page: "freecam",
    note: "Available while Free Cam is ON.",
    locked: o => !o.controls.freeCamKey
  }),
  {
    page: "freecam", id: "freecamLock", kind: "cycle", label: "Free Cam Lock", values: ["follow", "fixed"], names: { follow: "Follow", fixed: "Fixed" },
    tip: "Tap the Cam button: Free Cam, then Lock Position (the camera stays put and you control the character again), then Normal. Follow: the locked camera keeps aiming at the character. Fixed: the view stays as it was.",
    get: o => o.controls.freeCamLock,
    set: (o, v) => { o.controls.freeCamLock = v; }
  },

  // --- Halaman Free Lock (page: "freelock"): kamera mengorbit karakter, kepala tetap. Sensitivitas = Camera Sensitivity biasa (tidak ada slider sendiri) ---
  {
    page: "freelock", id: "freelockDistance", kind: "slider", min: 5, max: 50,   // persepuluh blok: 20 = 2,0 blok (bawaan)
    tip: "How far the camera orbits from your character. Look speed follows Camera Sensitivity.",
    get: o => Math.round(o.controls.freeLockDistance * 10),
    set: (o, v) => { o.controls.freeLockDistance = v / 10; },
    apply: ctx => ctx.freelock.refresh(),
    format: v => "Camera Distance: " + (v / 10).toFixed(1) + " blocks"
  },
  // Free Lock: OFF = tombol Free Lock hilang dan F4 tidak berfungsi (mode dimatikan)
  rot360("freelock360", "freelock"),
  Object.assign(fkey("freelock", "Free Lock", "freeLockKey", ctx => { if (!ctx.options.controls.freeLockKey) ctx.freelock.stop(); }), {
    page: "freelock",
    tip: "Tap the Free Lock button next to F5 (or F4): the camera orbits your character while your head and direction stay fixed, and you can still walk. Tap again to return to your previous view."
  }),

  // --- Halaman Zoom (page: "zoom"); tombol HUD Zoom (zoomButton) tetap di layar utama bersama Pick/Swap/Drop ---
  {
    page: "zoom", id: "zoomMax", kind: "slider", min: 2, max: 32,   // perbesaran terbesar (x)
    get: o => Math.round(o.controls.zoomMax),
    set: (o, v) => { o.controls.zoomMax = v; },
    apply: ctx => ctx.zoom.setLevel(ctx.zoom.level),   // skala yang sedang dipilih ikut dijepit ke batas baru
    format: v => "Max Zoom: " + v + "x"
  },
  {
    page: "zoom", id: "zoomSens", kind: "cycle", label: "Zoom Sensitivity", values: ["game", "custom"], names: { game: "Game Default", custom: "Custom" },
    tip: "Game Default: the game's Camera Sensitivity, lowered automatically as you zoom in. Custom: your own fixed sensitivity while zoomed (set below).",
    get: o => o.controls.zoomSens,
    set: (o, v) => { o.controls.zoomSens = v; }
  },
  Object.assign(flag("zoomPinch", "Pinch Zoom", "zoomPinch", "Touch screens: pinch with two fingers while zoomed to change the zoom. OFF: the C button only zooms in and out."), {
    page: "zoom",
    apply: ctx => { if (!ctx.options.controls.zoomPinch) ctx.zoom.resetLevel(); }   // OFF: skala hasil cubit dibuang, zoom kembali ke perbesaran bawaan
  }),
  {
    page: "zoom", id: "zoomSensValue", kind: "slider", min: 5, max: 500,   // persen: 100 = sama dengan Camera Sensitivity 100%
    note: "Set Zoom Sensitivity to Custom.",
    locked: o => o.controls.zoomSens !== "custom",
    get: o => Math.round(o.controls.zoomSensValue * 100),
    set: (o, v) => { o.controls.zoomSensValue = v / 100; },
    format: v => "Custom Sensitivity: " + v + "%"
  },
  {   // animasi dari aset (assets/zoom/zoom_in.json / zoom_out.json): daftar pilihan dibaca dari ZoomAnims saat dipakai
    page: "zoom", id: "zoomInAnim", kind: "cycle", label: "Zoom In Animation", get values() { return ZoomAnims.ids("in"); }, get names() { return ZoomAnims.names("in"); },
    get: o => o.controls.zoomInAnim,
    set: (o, v) => { o.controls.zoomInAnim = v; }
  },
  {
    page: "zoom", id: "zoomOutAnim", kind: "cycle", label: "Zoom Out Animation", get values() { return ZoomAnims.ids("out"); }, get names() { return ZoomAnims.names("out"); },
    get: o => o.controls.zoomOutAnim,
    set: (o, v) => { o.controls.zoomOutAnim = v; }
  },
  Object.assign(flag("zoomHand", "Hand in Zoom", "zoomHand", "OFF: your hand and held item are hidden while zooming (for roleplay, like looking through binoculars)."), { page: "zoom" }),
  Object.assign(flag("zoomBars", "Zoom Black Bars", "zoomBars", "ON: black bars slide in at the top and bottom while zooming, like Cinematic Camera. They stay behind the HUD."), { page: "zoom" }),

  // --- Halaman Screenshot (page: "screenshot") ---
  Object.assign(fkey("f2", "F2 Screenshot", "f2Key"), { page: "screenshot" }),
  {
    page: "screenshot", id: "shotHud", kind: "cycle", label: "Screenshot HUD", values: ["show", "hide"], names: { show: "Show", hide: "Hide" },
    tip: "Hide: the HUD is left out of screenshots. Menus, inventory and containers are still included.",
    get: o => o.controls.shotHud,
    set: (o, v) => { o.controls.shotHud = v; }
  },
  {
    page: "screenshot", id: "shotSize", kind: "cycle", label: "Screenshot Size", values: [360, 480, 720, 1080],
    names: { 360: "360p", 480: "480p", 720: "720p", 1080: "1080p HD" },
    get: o => o.controls.shotSize,
    set: (o, v) => { o.controls.shotSize = v; }
  },

  { id: "editor", kind: "disabled", wide: true, label: "Editor...", note: "Not available in this version." },
  { id: "keys", kind: "link", label: "Keyboard & Mouse...", screen: "keybinds" }
]);

// Entri satu halaman; page kosong = layar Controls utama
export const pageEntries = page => ENTRIES.filter(e => (e.page || null) === (page || null));

export const stateLabel = (e, o) => e.text ? e.text(o) : e.label + ": " + (e.get(o) ? "ON" : "OFF");
export const cycleLabel = (e, o) => e.label + ": " + (e.names[e.get(o)] || e.get(o));
export const cycleNext = (e, o) => { const i = e.values.indexOf(e.get(o)); e.set(o, e.values[(i + 1) % e.values.length]); };
