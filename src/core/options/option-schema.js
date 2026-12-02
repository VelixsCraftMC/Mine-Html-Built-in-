// Skema option.json: tiap kolom punya 'def' (default) dan 'check' (kembalikan nilai bersih,
// atau undefined bila tidak valid). Menambah opsi baru = menambah satu baris di sini.
const num = (def, min, max) => ({
  def,
  check: v => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined)
});

const bool = def => ({ def, check: v => (typeof v === "boolean" ? v : undefined) });

const oneOf = (def, list) => ({ def, check: v => (list.includes(v) ? v : undefined) });

// id animasi (huruf/angka/_/-): daftar yang berlaku ada di aset; id yang tidak dikenal dipakai sebagai animasi bawaan di features/zoom/zoom-anims.js
const animId = def => ({ def, check: v => (typeof v === "string" && /^[\w-]{1,32}$/.test(v) ? v : undefined) });

const name = def => ({
  def,
  check: v => {
    if (typeof v !== "string") return undefined;
    const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    return t.length >= 1 && t.length <= 16 ? t : undefined;
  }
});

// Path relatif ke .png; tanpa protokol, tanpa "/" di depan, tanpa "..". allowEmpty: "" = tidak dipakai
const PNG_PATH = /^(?![a-z][a-z0-9+.-]*:|\/|.*\.\.)[\w\-./ ]+\.png$/i;
const png = (def, allowEmpty = false) => ({
  def,
  check: v => {
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    if (t === "") return allowEmpty ? "" : undefined;
    return PNG_PATH.test(t) ? t : undefined;
  }
});

export const OptionSchema = {
  playerName: name("Steve"),
  cameraSensitivity: num(1.0, 0.1, 5.0), // pengali sensitivitas dasar kamera
  cameraSmoothing: num(1.0, 0, 3.0),     // penghalusan putaran kamera (1,0 = standar, 0 = langsung tanpa penghalusan)
  fov: num(70, 30, 110),                 // sudut pandang vertikal kamera (derajat)
  maxFps: num(60, 0, 260),               // batas FPS (frame per detik); 0 = tanpa batas (mengikuti refresh rate layar). 60 hemat baterai di HP 90/120/144 Hz
  dynamicResolution: bool(true),         // true = resolusi render turun otomatis bila GPU tidak mengejar refresh rate (FPS stabil), naik lagi bila lega
  minRenderScale: num(0.6, 0.5, 1),      // resolusi render terendah yang boleh dipakai dynamicResolution (1 = resolusi penuh)
  weatherRadius: num(3, 0, 10),          // radius efek cuaca (blok dari kamera): hujan digambar + percikan hanya di kotak sekitar kamera; 3 = hemat, Minecraft 26.x bawaan 10; 0 = tanpa efek hujan
  guiScale: num(0, 0, 8),                // skala GUI hotbar dan menu (bilangan bulat; 0 = Auto)
  hotbarScale: num(0.85, 0.3, 1.5),      // pengali ukuran hotbar terhadap skala GUI (1 = penuh; < 1 = lebih kecil)
  touchCircle: {
    enabled: bool(true),
    size: num(72, 32, 160)               // diameter cincin sentuh (px)
  },
  controls: {                            // layar Controls (screens/controls); tersimpan di localStorage dan menimpa option.json
    crosshair: bool(true),               // titik bidik di tengah layar (hanya sudut pandang orang pertama); true = Touch Circle otomatis nonaktif
    attackIndicator: {                   // indikator serang (Minecraft): "off" | "crosshair" (bilah di bawah crosshair) | "hotbar" (di samping hotbar)
      def: "crosshair",                  // boolean lama tetap dibaca: true = "crosshair", false = "off"
      check: v => (v === true ? "crosshair" : v === false ? "off" : ["off", "crosshair", "hotbar"].includes(v) ? v : undefined)
    },
    offhandSlot: bool(true),             // false = kotak offhand di hotbar mati: tidak tampil, tukar tangan tidak bekerja
    mouseSensitivity: num(1.0, 0.1, 5.0), // pengali sensitivitas mouse (komputer), di atas cameraSensitivity
    invertMouse: bool(false),            // true = mouse atas/bawah dibalik
    viewBobbing: bool(true),             // false = kamera dan tangan tidak bergoyang saat berjalan
    moveControl: oneOf("dpad", ["dpad", "analog", "analogFixed"]),   // kontrol gerak sentuh: dpad | analog (joystick muncul di jari, area kiri-bawah) | analogFixed (joystick tetap di kiri-bawah)
    actionButtons: bool(false),          // true = tombol Attack (tahan = hancurkan) dan Interact (tap = pasang / buka) tampil di HUD sentuh
    pickButton: bool(true),              // tombol Pick Block di HUD
    swapButton: bool(true),              // tombol tukar tangan di HUD
    zoomButton: bool(true),              // tombol Zoom (C) di HUD sentuh
    zoomMax: num(16, 2, 32),             // Controls > Zoom... > Max Zoom: perbesaran terbesar (x)
    zoomSens: oneOf("game", ["game", "custom"]),   // sensitivitas saat zoom: game = Camera Sensitivity dibagi perbesaran (bawaan); custom = zoomSensValue
    zoomSensValue: num(0.5, 0.05, 5),    // sensitivitas mandiri saat zoom (1,0 = sama dengan Camera Sensitivity 100%); hanya bila zoomSens = custom
    zoomPinch: bool(true),               // false = cubit layar tidak mengubah skala zoom (Android)
    zoomHand: bool(true),                // false = tangan / benda di tangan tidak ikut: disembunyikan selama zoom (roleplay: teropong, kamera)
    zoomBars: bool(false),               // true = black bar film atas + bawah muncul selama zoom (meluncur masuk / keluar seperti Cinematic)
    zoomInAnim: animId("smooth"),        // id animasi zoom in dari assets/zoom/zoom_in.json
    zoomOutAnim: animId("smooth"),       // id animasi zoom out dari assets/zoom/zoom_out.json
    dropButton: bool(true),              // tombol buang item di HUD
    f1Key: bool(true),                   // false = F1 (Hide HUD) dinonaktifkan: tombol sentuh disembunyikan, tombol keyboard-nya ditelan
    f2Key: bool(true),                   // false = F2 (Screenshot) dinonaktifkan
    f3Key: bool(true),                   // false = F3 (layar debug + Debug Options) dinonaktifkan
    f5Key: bool(true),                   // false = F5 (ganti perspektif) dinonaktifkan; kamera kembali ke orang pertama
    cinematicKey: bool(true),            // false = Cinematic Camera dinonaktifkan: tombol sentuh disembunyikan, tombol keyboard (F8) ditelan, mode dimatikan
    cinematicSpeed: num(1.0, 0.25, 3.0), // kecepatan kamera sinematik menyusul geseran (1,0 = bawaan; besar = cepat, kecil = lambat dan halus)
    cinematicStyle: oneOf("film", ["vanilla", "film"]),   // vanilla = hanya penghalus kamera (Minecraft Java); film = + black bar atas/bawah (di bawah HUD; kontrol tidak bergeser)
    cinematicHotbar: bool(true),         // gaya film: false = hotbar (beserta bar Survival dan nama benda) disembunyikan selama cinematic aktif
    freeCamKey: bool(true),              // false = Free Cam dinonaktifkan: tombol Cam disembunyikan, tombol keyboard (F9) ditelan, mode dimatikan
    freeCamNoclip: bool(true),           // true = kamera bebas menembus blok; false = blok menahan kamera
    freeCamSpeed: num(1.0, 0.25, 4.0),   // pengali kecepatan Free Cam (1,0 = kecepatan terbang kreatif)
    freeCamLock: oneOf("follow", ["follow", "fixed"]),   // kamera terkunci (tahan lama tombol Cam): follow = terus membidik karakter, fixed = arah pandang tetap
    free360: bool(false),                // true = Free Cam dan Free Lock bisa berputar 360 derajat (pitch tanpa batas, boleh terbalik); false = pitch dibatasi +-89,5
    freeLockKey: bool(true),             // false = Free Lock dinonaktifkan: tombol Free Lock disembunyikan, tombol keyboard (F4) ditelan, mode dimatikan
    freeLockDistance: num(2, 0.5, 5),    // Free Lock: jarak kamera mengorbit karakter (blok); sensitivitas putar = Camera Sensitivity biasa
    shotHud: oneOf("show", ["show", "hide"]),   // screenshot: show = HUD ikut tampil, hide = tanpa HUD (menu/inventory/container tetap ikut)
    shotSize: oneOf(720, [360, 480, 720, 1080]) // tinggi gambar screenshot (px): 360p / 480p / 720p / 1080p HD (sisi terpendek layar)
  },
  chat: {
    enabled: bool(true),                 // false = riwayat chat tidak ditampilkan di layar
    scale: num(1.0, 0.5, 3.0),           // pengali skala teks chat (skala GUI otomatis x nilai ini)
    maxLength: num(256, 16, 256),        // panjang maksimum satu pesan (karakter)
    opacity: num(0.5, 0, 1),             // transparansi latar baris (Text Background Opacity)
    visibleSeconds: num(10, 1, 60),      // lama pesan tampil sebelum memudar saat chat tertutup
    width: num(320, 0, 640),             // lebar kotak riwayat (px GUI, bawaan Minecraft 320); 0 = penuh sampai tepi kanan layar
    heightUnfocused: num(0, 0, 360),     // tinggi kotak saat chat tertutup (px GUI); 0 = pakai linesUnfocused
    heightFocused: num(0, 0, 360),       // tinggi kotak saat chat dibuka (px GUI); 0 = pakai linesFocused
    linesUnfocused: num(10, 1, 30),      // baris tampil saat chat tertutup (bila height = 0)
    linesFocused: num(20, 1, 40),        // baris tampil saat chat dibuka (bila height = 0)
    timestamps: bool(false),             // awali pesan dengan [HH:MM]
    compact: bool(true),                 // gabung pesan kembar jadi "pesan (N)"
    wrapIndent: bool(false)              // baris lanjutan diawali satu spasi (gaya Minecraft lama)
  },
  debug: {
    scale: num(1.0, 0.5, 3.0),           // pengali skala teks layar F3 (skala GUI otomatis x nilai ini)
    opacity: num(0.56, 0, 1)             // transparansi latar baris F3
  },
  video: {                               // Video Settings (screens/video); tersimpan di localStorage dan menimpa option.json
    clouds: bool(true),                  // awan (false = tidak digambar)
    particles: oneOf("all", ["all", "decreased", "minimal"]),   // kepadatan pecahan blok: all 100%, decreased 50%, minimal 25%
    entityShadows: bool(true),           // bayangan bulat di bawah pemain dan item
    vsync: bool(false),                  // false = loop game tidak menunggu refresh layar (FPS bisa melebihi refresh rate)
    renderDistance: num(5, 2, 16),       // jarak gambar (chunk); chunk digenerasi satu cincin di dalamnya (renderDistance - 1)
    simulationDistance: num(4, 2, 16),   // jarak simulasi item jatuh/entitas/penjalaran rumput (chunk)
    chunkFade: num(7, 0, 20),            // lama chunk baru memudar masuk, per 0,1 detik (0 = None)
    biomeBlend: num(2, 0, 7),            // radius campuran warna biome (0 = OFF, 2 = 5x5); dunia baru punya satu biome, jadi belum terlihat
    reduceFps: oneOf("afk", ["minimised", "afk"]),   // Reduce FPS When: minimised = 10 fps saat tersembunyi; afk = juga 30 fps setelah 1 mnt, 10 fps setelah 10 mnt tanpa input
    brightness: num(50, 0, 100),         // 0 = Moody, 50 = Default, 100 = Bright (filter kecerahan pada kanvas dunia)
    exclusiveFs: bool(false),            // layar penuh + Keyboard Lock (tombol seperti Esc dikirim ke game); hanya Chrome/Edge desktop
    smoothLighting: bool(true),          // false = cahaya datar per sisi (tanpa AO); mesh dibangun ulang
    chunkBuilder: oneOf("main", ["main", "blocking"]),   // main = dicicil per frame (3 ms); blocking = semua chunk tertunda dibangun sekaligus
    mipmapLevels: num(0, 0, 4),          // level mipmap atlas blok (0 = OFF)
    textureFiltering: oneOf("none", ["none", "standard"]),   // standard = tekstur jauh dihaluskan (membesar tetap tajam)
    anisotropic: num(0, 0, 4),           // 0 = OFF, 1..4 = 2x/4x/8x/16x (dibatasi GPU)
    entityDistance: num(100, 50, 500),   // % jarak entitas (item jatuh) terhadap simulationDistance
    cloudDistance: num(2, 2, 128),       // chunk; 2 (terendah) = Auto
    improvedTransparency: bool(true),    // chunk memudar masuk dua lintasan (tanpa sisi dalam tembus); false = satu lintasan
    lowPolyDistance: num(3, 1, 17),      // chunk sejauh ini atau lebih memakai mesh low poly (LOD); 17 = OFF (tanpa low poly)
    fog: bool(true),                     // kabut jarak pada blok dan item (false = tanpa kabut)
    sunMoon: bool(true),                 // matahari dan bulan digambar
    stars: bool(true),                   // bintang malam digambar
    particleDistance: num(64, 4, 64),    // jarak gambar pecahan (blok); 64 (tertinggi) = tanpa batas
    sky: bool(true),                     // false = langit satu warna datar (warna kabut); bintang, matahari, bulan, cahaya fajar, dan awan ikut tidak digambar
    flashSky: bool(true),                // cahaya oranye fajar/senja di cakrawala
    skyGradient: bool(true),             // false = langit satu warna tanpa pita cakrawala
    starsBlink: bool(true),              // bintang berkedip
    gpuPreset: oneOf("auto", ["auto", "low", "mid", "high"]),   // Graphics Preset: auto = ikut kelas GPU terdeteksi; low/mid/high = nilai paket (lihat gpu-profile.js)
    renderScale: num(100, 50, 100),      // Render Resolution (%): pengali resolusi kanvas di atas batas pixel density; PerfGovernor menurunkan lagi bila perlu
    maxDensity: num(0, 0, 3),            // Max Pixel Density: 0 = Auto (batas kelas GPU), selain itu batas dpr tetap (1 / 1.5 / 2)
    dynamicRes: bool(true),              // Dynamic Resolution: turunkan resolusi otomatis bila GPU tidak mengejar (PerfGovernor)
    lockFps: num(0, 0, 4000),            // Lock FPS: 0 = mati; 300-4000 = batas FPS tetap yang menimpa Max Framerate dan Force FPS (pemain memilih sendiri, ada peringatan)
    shaderPack: oneOf("off", ["off", "miniature"]),   // Shaders packs...: off = VulkanGL bawaan; miniature = pack Miniature 2.19 (id pack di src/shaders)
    shaderLight: num(90, 0, 200),        // Miniature LIGHT_BRIGHTNESS (%)
    shaderShadowDark: num(0, 0, 100),    // Miniature SHADOW_DARKNESS (%)
    shaderShadowBlue: num(20, 0, 50),    // Miniature SHADOW_BLUENESS (%)
    shaderFog: num(7, 0, 10),            // Miniature OVERWORLD_FOG_MAX_SLIDER (0 = kabut dekat sedikit, 10 = kabut mulai dekat)
    shaderShadows: bool(true),           // Miniature: shadow map matahari (ENABLE_SHADOWS)
    shaderShadowRes: oneOf(1024, [512, 1024, 2048]),   // resolusi shadow map (texel per sisi)
    shaderShadowDist: num(96, 32, 160),  // jarak bayangan (blok)
    shaderFlat: bool(true),              // Miniature FLAT_LIGHTING
    forceFps: bool(false)                // true = frame tidak menunggu refresh layar walau VSync ON, supaya FPS bisa 200+ (frame lebih tidak tampil)
  },
  skinPath: png("assets/skins/steve.png"),
  capePath: png("assets/cape/cape.png", true)
};
