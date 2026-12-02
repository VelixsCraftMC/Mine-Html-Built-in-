// Delapan tombol atas-tengah (jeda, Cam, cinematic, F1, F2, F3, chat, perspektif), dipusatkan; tanpa tekstur _pressed.
// Urutan = urutan di layar; menambah tombol cukup menambah id di IDS dan satu baris top() di bawah, posisi dipusatkan otomatis.
// stay: true = tetap tampil saat HUD disembunyikan, dalam mode transparan (F1/F2: supaya HUD bisa dimunculkan lagi dan screenshot tetap bisa diambil).
// Tombol F1/F2 ikut tergambar di screenshot (sesuai tampilan layar); nocap: true = tidak ikut tergambar (tidak dipakai di sini). isVisible: Cam/Cinematic/F1/F2/F3/F5 bisa dinonaktifkan di Controls (tombolnya hilang; celahnya dibiarkan).
const IDS = ["pause", "freecam", "cinematic", "f1", "f2", "f3", "chat", "perspective"];
const top = (id, h) => ({ id, icon: id, anchor: "top-center", sizePx: 32, offsetPx: [34 * IDS.indexOf(id) - 17 * (IDS.length - 1), 0], hitPadPx: 2, marginPx: 0, pressedIcon: false, ...h });
const right = n => 34 * IDS.indexOf("perspective") - 17 * (IDS.length - 1) + 34 * n;   // n tombol di kanan F5 (di luar deretan tengah)
const on = key => ({ options }) => options.controls[key] !== false;   // dinonaktifkan di Controls = tombol disembunyikan
const free = ({ screens }) => ["pause", "options", "skin-options", "confirm-link", "death"].every(s => !screens.has(s));

export default [
  top("pause", { onDown: ctx => free(ctx) && ctx.screens.push("pause") }),
  // Free Cam: ketuk = Free Cam -> Lock Position -> Normal (bergilir di tombol yang sama; ikon berganti gembok saat terkunci); tahan lama = kunci / lepas kunci; tampil ditekan selama aktif
  top("freecam", { isVisible: on("freeCamKey"), alt: "freecam_lock", altWhen: ({ freecam }) => freecam.locked, isPressed: ctx => ctx.freecam.on, onDown: ctx => ctx.freecam.press(), onUp: ctx => ctx.freecam.release() }),
  // Cinematic Camera: nyala/mati (tampil ditekan selama aktif)
  top("cinematic", { isVisible: on("cinematicKey"), isPressed: ctx => ctx.cinematic.active, onDown: ctx => ctx.cinematic.toggle() }),
  // F1: sembunyikan / tampilkan HUD
  top("f1", { stay: true, isVisible: on("f1Key"), onDown: ctx => ctx.hudVis.toggle() }),
  // F2: screenshot dunia (PNG diunduh)
  top("f2", { stay: true, isVisible: on("f2Key"), onDown: ctx => ctx.shot.request() }),
  // F3: sentuh singkat = nyala/mati; ditahan = Debug Options (seperti Minecraft Java 26.x)
  top("f3", { isVisible: on("f3Key"), onDown: ctx => ctx.debug.pressF3(ctx), onUp: ctx => ctx.debug.releaseF3() }),
  // Chat dibuka saat jari diangkat agar papan ketik mau muncul
  top("chat", { onUp: ({ screens }) => { if (!screens.has("chat") && !screens.has("sleep")) screens.push("chat"); } }),
  top("perspective", { isVisible: on("f5Key"), onDown: ({ camera }) => camera.cyclePerspective() }),
  // Free Lock: tombol baru tepat di kanan F5 (di luar deretan tengah, jadi tombol lain tidak bergeser). Ketuk = kamera mengorbit karakter (kepala tetap); ketuk lagi = kembali ke pandangan sebelumnya. Ikon berganti saat aktif
  top("perspective", { id: "freelock", icon: "freelock", alt: "freelock_on", altWhen: ({ freelock }) => freelock.on, offsetPx: [right(1), 0], isVisible: on("freeLockKey"), isPressed: ctx => ctx.freelock.on, onDown: ctx => ctx.freelock.toggle() })
];
