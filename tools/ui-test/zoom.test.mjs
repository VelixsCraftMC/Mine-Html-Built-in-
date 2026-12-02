// Tes logika murni zoom: animasi masuk/keluar, tahan C + roda, toggle + cubit Android, FOV optik, sensitivitas, keybind
import { install } from "./fake-dom.mjs";
install();
globalThis.localStorage = { getItem: () => null, setItem() {} };
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const near = (a, b, e = 1e-3) => Math.abs(a - b) < e;

const { Camera } = await import(P + "features/camera/camera.js");
const { Zoom } = await import(P + "features/zoom/zoom.js");
const { ZoomConfig: C } = await import(P + "features/zoom/config.js");
const { ZoomPinch } = await import(P + "features/zoom/zoom-pinch.js");
const { TouchAction } = await import(P + "core/input/touch-action.js");
const { TouchLook } = await import(P + "core/input/touch-look.js");
const { KeyBinds } = await import(P + "features/keybinds/keybinds.js");
const { ACTIONS } = await import(P + "features/keybinds/key-actions.js");

const screens = { pausesGame: false, has: () => false };
const mk = () => { const camera = new Camera(70); return { camera, screens, glContext: null }; };
const run = (z, ms) => { for (let t = 0; t < ms; t += 16) z.update(16); };

// --- kamera: zoom optik ---
const cam = new Camera(70);
cam.update(16 / 9);
const f0 = cam.projMatrix[5];
cam.setZoom(2); cam.update(16 / 9);
ok(near(cam.projMatrix[5], f0 * 2, 1e-4), "zoom 2x: panjang fokus proyeksi 2x (objek tampak 2x lebih besar)");
cam.setZoom(0.3); ok(cam.zoomMag === 1, "zoom < 1 dijepit ke 1");
cam.setZoom(1); cam.rotate(100, 0); const y1 = cam.targetYaw;
cam.targetYaw = 0; cam.setZoom(4); cam.rotate(100, 0);
ok(near(cam.targetYaw, y1 / 4, 1e-9), "sensitivitas dibagi perbesaran (zoom 4x = 1/4)");

// --- hold (komputer): animasi masuk dan keluar ---
let c = mk(), z = new Zoom(c);
z.update(16); ok(c.camera.zoomMag === 1 && z.mag === 1, "awal: tanpa zoom");
z.setHeld(true); z.update(16);
ok(z.mag > 1 && z.mag < C.defaultMag, "tahan C: zoom in BERANIMASI (belum langsung penuh): " + z.mag.toFixed(3));
run(z, 1500);
ok(near(z.mag, C.defaultMag), "tahan C lama: sampai skala bawaan " + C.defaultMag + "x");
z.setHeld(false); z.update(16);
ok(z.mag < C.defaultMag && z.mag > 1, "lepas C: zoom out beranimasi");
run(z, 1500);
ok(z.mag === 1 && c.camera.zoomMag === 1, "zoom out selesai tepat di 1x (tanpa animasi menggantung)");

// --- roda mouse: skala ---
z.setHeld(true); run(z, 1500);
const l0 = z.level;
z.wheel(-100); ok(z.level > l0 && near(z.level, l0 * C.wheelStep, 1e-6), "scroll naik = skala naik satu langkah");
z.wheel(100); z.wheel(100); ok(z.level < l0, "scroll turun = skala turun");
for (let i = 0; i < 100; i++) z.wheel(-100);
ok(z.level === C.maxMag, "skala dijepit ke maksimum " + C.maxMag);
for (let i = 0; i < 200; i++) z.wheel(100);
ok(z.level === C.minMag, "skala dijepit ke minimum " + C.minMag);
z.wheel(-3, 1); ok(z.level > C.minMag, "mode baris (Firefox) ikut terhitung");
run(z, 1500); ok(near(z.mag, z.level), "perbesaran menyusul skala baru dengan halus");
z.setHeld(false); run(z, 1500);

// --- Android: toggle + menu menutup mode zoom ---
c = mk(); z = new Zoom(c); z.setLevel(C.defaultMag);
z.toggle(); ok(z.toggled && z.active, "ketuk C: mode zoom nyala");
run(z, 1500); ok(near(z.mag, C.defaultMag), "zoom tanpa cubit: memakai skala bawaan");
z.toggle(); run(z, 1500); ok(z.mag === 1 && !z.active, "ketuk C lagi: keluar mode zoom (animasi selesai di 1x)");
z.toggle(); run(z, 300);
screens.has = id => id === "chat"; z.update(16);
ok(!z.toggled, "chat/inventory/death terbuka: mode zoom otomatis berakhir");
screens.has = () => false; run(z, 1500);
z.toggle(); screens.pausesGame = true; z.update(16); ok(!z.toggled, "menu jeda: mode zoom berakhir"); screens.pausesGame = false; run(z, 1500);

// --- cubit layar ---
const cv = document.createElement("canvas");
const touch = new TouchAction(cv), look = new TouchLook(cv);
c = mk(); z = new Zoom(c); z.pinch = null;
const pinch = new ZoomPinch(cv, z, look, touch);
const ev = (type, list) => (cv.ls[type] || []).forEach(f => f({ type, changedTouches: list, preventDefault() {} }));
const T = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
// satu jari memegang (akan menjadi tap/tahan), lalu jari kedua datang saat mode zoom MATI: tidak terjadi apa-apa
ev("touchstart", [T(1, 100, 100)]); ev("touchstart", [T(2, 200, 100)]);
ok(!pinch.pinching && !look.suspended, "cubit di luar mode zoom diabaikan");
ev("touchend", [T(1, 100, 100)]); ev("touchend", [T(2, 200, 100)]);

touch.attackQueued = false; z.toggle(); const base = z.level;
ev("touchstart", [T(1, 100, 100)]);
ok(touch.touchId === 1 && !touch.moved, "satu jari: sentuhan biasa (kamera/serang)");
ev("touchstart", [T(2, 200, 100)]);
ok(pinch.pinching && look.suspended && touch.moved && !touch.holding, "dua jari: cubit mulai, geser kamera + hancurkan dibekukan");
ev("touchmove", [T(2, 300, 100)]); // jarak 100 -> 200 = 2x
ok(near(z.level, base * 2, 1e-6), "jari merenggang 2x: skala 2x (" + z.level.toFixed(2) + ")");
ev("touchmove", [T(2, 150, 100)]); // jarak 50 = 0.5x
ok(near(z.level, base * 0.5, 1e-6), "jari merapat: skala turun");
ev("touchmove", [T(2, 5000, 100)]); ok(z.level === C.maxMag, "cubit dijepit ke maksimum");
ev("touchend", [T(2, 5000, 100)]);
ok(!pinch.pinching && !look.suspended, "satu jari diangkat: cubit selesai, kamera bebas lagi");
ev("touchend", [T(1, 100, 100)]);
ok(!touch.attackQueued, "cubit tidak meninggalkan serangan (tap) tersisa");
// skala setelah cubit diingat dan dipakai ketika masuk mode zoom lagi (tanpa cubit)
z.toggle(); run(z, 1500); ok(z.mag === 1, "keluar mode zoom setelah cubit");
z.toggle(); run(z, 1500); ok(near(z.mag, z.level) && z.level === C.maxMag, "masuk lagi tanpa cubit: skala hasil cubit terakhir diingat");
// mode zoom berakhir saat dicubit
ev("touchstart", [T(5, 0, 0)]); ev("touchstart", [T(6, 100, 0)]); ok(pinch.pinching, "cubit lagi");
z.toggle(); ev("touchmove", [T(6, 200, 0)]); ok(!pinch.pinching && !look.suspended, "mode zoom berakhir saat cubit: kamera dibebaskan");
ev("touchend", [T(5, 0, 0)]); ev("touchend", [T(6, 200, 0)]);
pinch.dispose(); ok(cv.ls.touchstart.length === 2, "dispose melepas pendengar cubit (sisa: TouchAction + TouchLook)");

// --- keybind ---
const kb = new KeyBinds(ACTIONS);
const a = kb.find("KeyC", []);
ok(a && a.id === "zoom" && a.hold === true, "tombol C = aksi zoom (hold)");
ok(kb.find("KeyC", ["Ctrl"]) === null, "Ctrl+C tidak memicu zoom (salin browser aman)");
const zc = { zoom: { held: false, setHeld(v) { this.held = v; } } };
a.down(zc, null, null); ok(zc.zoom.held, "tekan C -> setHeld(true)");
a.up(zc, null); ok(!zc.zoom.held, "lepas C -> setHeld(false)");
ok(kb.clashes("zoom").length === 0, "C tidak bentrok dengan aksi lain");


// --- Pengaturan zoom: Max Zoom, sensitivitas, Pinch Zoom, animasi dari aset ---
{
  const { ZoomAnims, cubicBezier, cleanAnim } = await import(P + "features/zoom/zoom-anims.js");
  const fs = await import("node:fs");
  const J = n => JSON.parse(fs.readFileSync(new URL("../../assets/zoom/" + n, import.meta.url), "utf8"));
  const ain = J("zoom_in.json"), aout = J("zoom_out.json");
  ok(ain.animations.every(a => cleanAnim(a)) && aout.animations.every(a => cleanAnim(a)), "aset zoom_in.json + zoom_out.json: semua animasi valid");
  ok(ain.animations.some(a => a.id === ain.default) && aout.animations.some(a => a.id === aout.default), "aset: animasi bawaan ada di daftar");
  await ZoomAnims.load(async url => ({ ok: true, json: async () => J(url.split("/").pop()) }));
  ok(ZoomAnims.ids("in").join() === ain.animations.map(a => a.id).join() && ZoomAnims.ids("out").join() === aout.animations.map(a => a.id).join(), "ZoomAnims memuat daftar dari aset: in=" + ZoomAnims.ids("in").join("/") + " out=" + ZoomAnims.ids("out").join("/"));
  ok(!ZoomAnims.ids("out").includes("bounce") && ZoomAnims.ids("in").includes("bounce"), "Bounce hanya untuk zoom in");
  await ZoomAnims.load(async () => { throw new Error("offline"); });
  ok(ZoomAnims.ids("in").length >= 3 && ZoomAnims.get("in", "smooth").durationMs === 260, "aset gagal dimuat: animasi bawaan dipakai (game tetap jalan)");
  ok(ZoomAnims.get("in", "tidak-ada").id === ZoomAnims.defaultId("in"), "id tak dikenal -> animasi bawaan");
  ok(cleanAnim({ id: "x", durationMs: 100, bezier: [2, 0, 1, 1] }) === null && cleanAnim({ id: "a b", durationMs: 1, bezier: [0, 0, 1, 1] }) === null && cleanAnim({ id: "y", durationMs: 99999, bezier: [0, 0, 1, 1] }).durationMs === 3000, "animasi rusak ditolak; durasi dijepit 3000 ms");
  const lin = cubicBezier(0, 0, 1, 1), eo = cubicBezier(0.22, 1, 0.36, 1), bo = cubicBezier(0.34, 1.56, 0.64, 1);
  ok(near(lin(0.3), 0.3, 1e-4) && eo(0) === 0 && eo(1) === 1 && eo(0.1) > 0.25 && eo(0.5) > 0.8, "bezier: linear lurus; ease-out cepat di awal");
  let peak = 0; for (let i = 1; i < 100; i++) peak = Math.max(peak, bo(i / 100)); ok(peak > 1.02, "bezier Bounce melampaui 1 (" + peak.toFixed(3) + ")");

  const mkz = o => { const c = mk(); c.options = { controls: Object.assign({ zoomMax: 16, zoomSens: "game", zoomSensValue: 0.5, zoomPinch: true, zoomInAnim: "smooth", zoomOutAnim: "smooth" }, o) }; return { c, z: new Zoom(c) }; };
  const dur = (z, want) => { let t = 0; const fn = want ? (() => z.mag >= z.level - 1e-3) : (() => z.mag <= 1.001); while (!fn() && t < 5000) { z.update(8); t += 8; } return t; };
  // animasi masuk: durasi mengikuti aset
  let r = mkz({ zoomInAnim: "slow" }); r.z.setHeld(true); const tSlow = dur(r.z, true);
  r = mkz({ zoomInAnim: "quick" }); r.z.setHeld(true); const tQuick = dur(r.z, true);
  ok(tQuick < tSlow && tSlow >= 300 && tSlow <= 700, "animasi zoom in dari aset: Quick (" + tQuick + " ms) lebih cepat dari Slow (" + tSlow + " ms)");
  r = mkz({ zoomInAnim: "instant" }); r.z.setHeld(true); r.z.update(8); r.z.update(8);
  ok(near(r.z.mag, r.z.level, 1e-6), "Instant: zoom in langsung penuh");
  r = mkz({ zoomInAnim: "instant", zoomOutAnim: "instant" }); r.z.setHeld(true); r.z.update(8); r.z.update(8); r.z.setHeld(false); r.z.update(8); r.z.update(8);
  ok(r.z.mag === 1, "Instant: zoom out langsung 1x");
  r = mkz({ zoomOutAnim: "slow" }); r.z.setHeld(true); run(r.z, 1500); r.z.setHeld(false); const tOut1 = dur(r.z, false);
  r = mkz({ zoomOutAnim: "quick" }); r.z.setHeld(true); run(r.z, 1500); r.z.setHeld(false); const tOut2 = dur(r.z, false);
  ok(tOut2 < tOut1, "animasi zoom out dari aset: Quick (" + tOut2 + " ms) lebih cepat dari Slow (" + tOut1 + " ms)");
  r = mkz({ zoomInAnim: "bounce" }); r.z.setHeld(true); let hi = 0; for (let t = 0; t < 700; t += 8) { r.z.update(8); hi = Math.max(hi, r.z.mag); }
  ok(hi > r.z.level * 1.02 && near(r.z.mag, r.z.level, 1e-3), "Bounce: melampaui skala lalu mantap di skala (" + hi.toFixed(2) + " -> " + r.z.mag.toFixed(2) + ")");
  r = mkz({}); r.z.setHeld(true); run(r.z, 1500); r.z.setHeld(false); r.z.update(8); r.z.setHeld(true);
  let mid = r.z.mag; r.z.update(8); ok(r.z.mag > mid || r.z.mag <= r.z.level, "ganti arah di tengah animasi: mulai dari perbesaran sekarang (tanpa lompatan)");
  r = mkz({ zoomInAnim: "tidak-ada" }); r.z.setHeld(true); run(r.z, 800); ok(near(r.z.mag, r.z.level), "pilihan animasi tak dikenal: animasi bawaan");

  // Max Zoom
  r = mkz({ zoomMax: 4 }); for (let i = 0; i < 100; i++) r.z.wheel(-100); ok(r.z.level === 4, "Max Zoom 4x: roda tidak melewati 4x");
  r.z.setHeld(true); run(r.z, 1500); ok(near(r.z.mag, 4), "Max Zoom 4x: perbesaran berhenti di 4x");
  r.c.options.controls.zoomMax = 2; r.z.update(8); ok(r.z.level === 2, "Max Zoom diturunkan saat zoom: skala dijepit ke 2x");
  r.c.options.controls.zoomMax = 32; for (let i = 0; i < 200; i++) r.z.wheel(-100); ok(r.z.level === 32, "Max Zoom 32x tercapai");

  // Sensitivitas: game default vs custom
  r = mkz({ zoomSens: "game" }); r.z.setLevel(4); r.z.setHeld(true); run(r.z, 1500);
  const base = r.c.camera.sensitivity; r.c.camera.targetYaw = 0; r.c.camera.rotate(100, 0);
  ok(near(r.c.camera.targetYaw, 100 * base / 4, 1e-9), "Zoom Sensitivity = Game Default: Camera Sensitivity dibagi perbesaran (4x)");
  r = mkz({ zoomSens: "custom", zoomSensValue: 1 }); r.z.setLevel(4); r.z.setHeld(true); run(r.z, 1500);
  r.c.camera.targetYaw = 0; r.c.camera.rotate(100, 0);
  ok(near(r.c.camera.targetYaw, 100 * base, 1e-9), "Custom 100% saat zoom 4x: tetap (tidak dibagi perbesaran)");
  r.c.options.controls.zoomSensValue = 0.25; r.z.update(8); r.c.camera.targetYaw = 0; r.c.camera.rotate(100, 0);
  ok(near(r.c.camera.targetYaw, 100 * base * 0.25, 1e-9), "Custom 25%: sensitivitas mandiri");
  r.c.camera.setSensitivityScale(3); r.c.camera.targetYaw = 0; r.c.camera.rotate(100, 0);
  ok(near(r.c.camera.targetYaw, 100 * base * 0.25, 1e-9), "Custom tidak bergantung Camera Sensitivity game");
  r.c.camera.setSensitivityScale(1);
  r.z.setHeld(false); run(r.z, 1500); r.c.camera.targetYaw = 0; r.c.camera.rotate(100, 0);
  ok(near(r.c.camera.targetYaw, 100 * base, 1e-9), "setelah zoom out: sensitivitas normal kembali");
  r = mkz({ zoomSens: "custom", zoomSensValue: 0.25 }); r.z.setLevel(4); r.z.setHeld(true); r.z.update(8);
  { const cam = r.c.camera, auto = base / cam.zoomMag, custom = base * 0.25, k = cam.lookScale();
    ok(cam.zoomMag > 1 && cam.zoomMag < 1.25 && k > Math.min(auto, custom) && k < Math.max(auto, custom), "sensitivitas bercampur halus di awal zoom in (tanpa lompatan): " + k.toExponential(2));
    cam.targetYaw = 0; cam.rotate(100, 0); const y = cam.targetYaw; cam.free.tYaw = 0; cam.rotateFree(100, 0);
    ok(near(cam.free.tYaw, y, 1e-12), "Free Cam memakai sensitivitas zoom yang sama"); }
  r.c.camera.setZoomSens(0); r.c.camera.setZoom(1); ok(near(r.c.camera.lookScale(), base, 1e-12), "tanpa zoom: lookScale = sensitivitas biasa");

  // Pinch Zoom ON/OFF
  const cv2 = document.createElement("canvas"), t2 = new TouchAction(cv2), l2 = new TouchLook(cv2);
  r = mkz({ zoomPinch: false }); r.z.pinch = null; const pz = new ZoomPinch(cv2, r.z, l2, t2);
  const ev2 = (type, list) => (cv2.ls[type] || []).forEach(f => f({ type, changedTouches: list, preventDefault() {} }));
  const T2 = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
  r.z.toggle(); const lv = r.z.level;
  ev2("touchstart", [T2(1, 100, 100)]); ev2("touchstart", [T2(2, 200, 100)]); ev2("touchmove", [T2(2, 400, 100)]);
  ok(!pz.pinching && !l2.suspended && r.z.level === lv, "Pinch Zoom OFF: dua jari tidak mengubah skala dan kamera tidak dibekukan");
  ev2("touchend", [T2(1, 100, 100)]); ev2("touchend", [T2(2, 400, 100)]);
  r.c.options.controls.zoomPinch = true;
  ev2("touchstart", [T2(1, 100, 100)]); ev2("touchstart", [T2(2, 200, 100)]); ev2("touchmove", [T2(2, 300, 100)]);
  ok(pz.pinching && near(r.z.level, lv * 2, 1e-6), "Pinch Zoom ON: cubit mengubah skala");
  r.c.options.controls.zoomPinch = false; ev2("touchmove", [T2(2, 400, 100)]);
  ok(!pz.pinching && !l2.suspended, "Pinch Zoom dimatikan saat dicubit: cubit berhenti");
  ev2("touchend", [T2(1, 100, 100)]); ev2("touchend", [T2(2, 400, 100)]); pz.dispose();
  r = mkz({ zoomPinch: false }); r.z.toggle(); run(r.z, 1500); ok(near(r.z.mag, r.z.level), "Pinch OFF: tombol C tetap zoom in/out tanpa cubit");

  // Skema + entri Controls
  const { OptionSchema } = await import(P + "core/options/option-schema.js"), S = OptionSchema.controls;
  ok(S.zoomMax.def === 16 && S.zoomMax.check(99) === 32 && S.zoomMax.check(0) === 2 && S.zoomSens.check("custom") === "custom" && S.zoomSens.check("x") === undefined, "skema: zoomMax 2..32, zoomSens game/custom");
  ok(S.zoomPinch.def === true && S.zoomInAnim.def === "smooth" && S.zoomInAnim.check("bounce") === "bounce" && S.zoomInAnim.check("../x") === undefined && S.zoomOutAnim.check(5) === undefined, "skema: zoomPinch, id animasi (huruf/angka/-/_ saja)");
  const { ENTRIES, cycleNext, cycleLabel, stateLabel } = await import(P + "screens/controls/controls-entries.js");
  const E = id => ENTRIES.find(e => e.id === id), o = { controls: { zoomMax: 16, zoomSens: "game", zoomSensValue: 0.5, zoomPinch: true, zoomInAnim: "smooth", zoomOutAnim: "smooth" } };
  await ZoomAnims.load(async url => ({ ok: true, json: async () => J(url.split("/").pop()) }));
  ok(E("zoomMax").format(16) === "Max Zoom: 16x" && (E("zoomMax").set(o, 8), o.controls.zoomMax === 8), "slider Max Zoom");
  ok(cycleLabel(E("zoomSens"), o) === "Zoom Sensitivity: Game Default" && (cycleNext(E("zoomSens"), o), cycleLabel(E("zoomSens"), o) === "Zoom Sensitivity: Custom"), "Zoom Sensitivity: Game Default -> Custom");
  ok(E("zoomSensValue").locked(o) === false && E("zoomSensValue").locked({ controls: { zoomSens: "game" } }) === true, "slider Custom Sensitivity terkunci bila Game Default");
  ok(E("zoomSensValue").format(50) === "Custom Sensitivity: 50%" && (E("zoomSensValue").set(o, 150), o.controls.zoomSensValue === 1.5), "slider Custom Sensitivity");
  ok(stateLabel(E("zoomPinch"), o) === "Pinch Zoom: ON" && (E("zoomPinch").set(o, false), stateLabel(E("zoomPinch"), o) === "Pinch Zoom: OFF"), "toggle Pinch Zoom");
  const n = ZoomAnims.ids("in").length; const seen = [];
  for (let i = 0; i < n; i++) { seen.push(o.controls.zoomInAnim); cycleNext(E("zoomInAnim"), o); }
  ok(new Set(seen).size === n && o.controls.zoomInAnim === "smooth", "Zoom In Animation berputar lewat semua animasi aset (" + seen.join(",") + ")");
  o.controls.zoomOutAnim = "slow"; ok(cycleLabel(E("zoomOutAnim"), o) === "Zoom Out Animation: Slow", "label Zoom Out Animation memakai nama dari aset");
  o.controls.zoomOutAnim = "hilang"; cycleNext(E("zoomOutAnim"), o); ok(ZoomAnims.ids("out").includes(o.controls.zoomOutAnim), "id animasi yang sudah tidak ada: ketuk kembali ke animasi yang valid");
  let lv2 = null; E("zoomMax").apply({ zoom: { level: 12, setLevel(v) { lv2 = v; } } }); ok(lv2 === 12, "Max Zoom: apply menjepit skala yang sedang dipilih");
}

console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
