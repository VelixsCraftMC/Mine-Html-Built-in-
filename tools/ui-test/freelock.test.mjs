// Tes logika murni Free Lock: mode kamera FREE_LOOK (orbit, simpan / pulihkan arah), FreeLock (nyala / mati, jarak, saling meniadakan dengan Free Cam),
// opsi Controls, halaman "Free Lock...", tombol HUD dan keyboard.
import { install } from "./fake-dom.mjs";
install();
globalThis.localStorage = { getItem: () => null, setItem() {} };
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;

const { Camera, PerspectiveMode: PM, LOOK_DIST_MIN, LOOK_DIST_MAX, LOOK_DIST_DEF } = await import(P + "features/camera/camera.js");
const { FreeLock } = await import(P + "features/freelock/free-lock.js");
const { FreeCam } = await import(P + "features/freecam/free-cam.js");
const { OptionSchema } = await import(P + "core/options/option-schema.js");
const { ENTRIES, PAGES, pageEntries } = await import(P + "screens/controls/controls-entries.js");
const { ACTIONS } = await import(P + "features/keybinds/key-actions.js");

ok(LOOK_DIST_DEF === 2 && LOOK_DIST_MAX === 5, "jarak bawaan 2, maksimum 5");

// --- Camera: mode FREE_LOOK ---
{
  const cam = new Camera(70);
  cam.yaw = cam.targetYaw = 1; cam.pitch = cam.targetPitch = 0.2;
  cam.follow([10, 0, 20], 1.62);
  cam.mode = PM.THIRD_PERSON_BACK;
  ok(cam.enterLook(2) && cam.mode === PM.FREE_LOOK, "enterLook: mode FREE_LOOK");
  ok(cam.saved && cam.saved.mode === PM.THIRD_PERSON_BACK && cam.saved.yaw === 1 && cam.saved.pitch === 0.2, "arah + mode sebelum Free Lock disimpan");
  ok(near(cam.look.yaw, 1) && near(cam.look.pitch, 0.2), "orbit mulai dari pandangan yang sedang tampil");
  cam.cyclePerspective(); ok(cam.mode === PM.FREE_LOOK, "tombol perspektif tidak berpengaruh saat Free Lock");
  ok(!cam.enterFree() && cam.mode === PM.FREE_LOOK, "Free Cam tidak bisa menimpa Free Lock langsung");

  // orbit: kamera mengitari mata karakter pada jarak look.dist, arah karakter tidak berubah
  cam.smoothScale = 0; cam.setLookDist(2);
  cam.rotateLook(300, -100);
  cam.update(1.5);
  const eye = [10, 1.62, 20], d = Math.hypot(cam.position[0] - eye[0], cam.position[1] - eye[1], cam.position[2] - eye[2]);
  ok(near(d, 2, 1e-3), "jarak kamera ke mata karakter = 2 blok setelah diputar");
  ok(cam.yaw === 1 && cam.pitch === 0.2 && cam.targetYaw === 1 && cam.targetPitch === 0.2, "yaw / pitch karakter (kepala) tidak berubah saat orbit diputar");
  cam.setLookDist(5); cam.update(1.5);
  ok(near(Math.hypot(cam.position[0] - eye[0], cam.position[1] - eye[1], cam.position[2] - eye[2]), 5, 1e-3), "jarak 5 blok berlaku");
  cam.setLookDist(99); ok(cam.look.dist === LOOK_DIST_MAX, "jarak dijepit ke maksimum 5");
  cam.setLookDist(0); ok(cam.look.dist === LOOK_DIST_MIN, "jarak dijepit ke minimum");
  cam.setLookDist(NaN); ok(cam.look.dist === LOOK_DIST_DEF, "jarak tidak valid -> bawaan 2");

  // sensitivitas sama dengan kamera biasa (lookScale)
  const a = new Camera(70), b = new Camera(70);
  a.setSensitivityScale(2); b.setSensitivityScale(2); a.smoothScale = b.smoothScale = 0;
  a.rotate(50, 0); b.enterLook(2); b.rotateLook(50, 0);
  ok(near(a.yaw, b.look.yaw), "sensitivitas putar Free Lock = kamera biasa");
  a.setZoom(4); b.setZoom(4); a.targetYaw = a.yaw = 0; b.look.yaw = b.look.tYaw = 0; a.rotate(50, 0); b.rotateLook(50, 0);
  ok(near(a.yaw, b.look.yaw), "sensitivitas saat zoom juga sama");

  // pitch dijepit
  cam.rotateLook(0, 1e6); ok(cam.look.tPitch <= Math.PI / 2, "pitch orbit dijepit");

  // keluar: pulih persis
  cam.look.yaw = 3;
  ok(cam.exitLook() && cam.mode === PM.THIRD_PERSON_BACK && cam.yaw === 1 && cam.pitch === 0.2 && cam.saved === null, "exitLook: mode + arah sebelum Free Lock pulih");
  cam.mode = PM.THIRD_PERSON_FRONT; cam.enterLook(2);
  ok(near(cam.look.yaw, 1 + Math.PI) && near(cam.look.pitch, -0.2), "dari orang ketiga depan: orbit mulai dari sisi depan");
  cam.resetPerspective(); ok(cam.mode === PM.FREE_LOOK && cam.saved.mode === PM.FIRST_PERSON, "resetPerspective saat Free Lock: hanya mode tersimpan yang direset");
  cam.exitLook(); ok(cam.mode === PM.FIRST_PERSON, "setelah Free Lock: orang pertama");
  cam.smoothScale = 1; cam.enterLook(2); cam.look.tYaw = cam.look.yaw + 1; cam.smoothLook(40);
  ok(cam.look.yaw < cam.look.tYaw && cam.look.yaw > 0, "smoothLook: menyusul target dengan halus");
}

// --- 360 derajat ---
{
  const cam = new Camera(70); cam.smoothScale = 0;
  cam.enterFree(); cam.rotateFree(0, 1e6); ok(cam.free.tPitch < 1.57, "Free Cam: 360 OFF -> pitch dibatasi");
  cam.full360 = true; cam.rotateFree(0, 1e6); ok(cam.free.tPitch > 100, "Free Cam: 360 ON -> pitch tanpa batas");
  cam.free.pos[0] = 3; cam.free.pitch = cam.free.tPitch = Math.PI; cam.update(1.5);
  ok(cam.viewMatrix[5] < 0, "pitch 180: kamera terbalik (sumbu atas kamera menghadap ke bawah)");
  cam.full360 = false; cam.smoothFree(16); ok(cam.free.pitch < 1.57 && cam.free.tPitch < 1.57, "360 dimatikan: pitch kembali ke batas");
  const c2 = new Camera(70); c2.smoothScale = 0; c2.enterLook(2);
  c2.rotateLook(0, 1e6); ok(c2.look.tPitch < 1.57, "Free Lock: 360 OFF -> dibatasi");
  c2.full360 = true; c2.rotateLook(0, 1e6); ok(c2.look.tPitch > 100, "Free Lock: 360 ON -> tanpa batas");
  c2.look.pitch = c2.look.tPitch = 3; c2.follow([0, 0, 0], 1.62); c2.update(1.5);
  ok(Math.hypot(c2.position[0], c2.position[1] - 1.62, c2.position[2]) > 1.99, "Free Lock 360: jarak orbit tetap saat terbalik");
}

// --- FreeLock ---
const mkCtx = () => {
  const cam = new Camera(70);
  cam.follow([0, 0, 0], 1.62); cam.update(1.5);
  const ctx = { camera: cam, player: { pos: [0, 0, 0], eye: 1.62, dead: false }, options: { controls: {} }, freecam: null };
  ctx.freelock = new FreeLock(ctx);
  return ctx;
};
{
  const ctx = mkCtx(), fl = ctx.freelock;
  ok(!fl.on && fl.distance() === 2, "awal: mati, jarak 2");
  ok(fl.toggle() && fl.on && ctx.camera.mode === PM.FREE_LOOK && ctx.camera.look.dist === 2, "toggle: nyala");
  ctx.options.controls.freeLockDistance = 4; fl.update(16);
  ok(ctx.camera.look.dist === 4, "jarak dari opsi berlaku langsung");
  ctx.options.controls.freeLockDistance = 50; ok(fl.distance() === 5, "opsi di luar batas dijepit ke 5");
  fl.rotate(10, 10); ok(ctx.camera.look.tYaw !== ctx.camera.look.yaw || ctx.camera.look.tPitch !== 0, "rotate menggeser orbit");
  ok(fl.toggle() === true && !fl.on && ctx.camera.mode === PM.FIRST_PERSON, "toggle lagi: mati, kamera kembali");
  ok(fl.start() && (ctx.player.dead = true) && (fl.update(16), !fl.on) && ctx.camera.mode === PM.FIRST_PERSON, "mati: Free Lock mati sendiri");
  ctx.player.dead = false; ok(fl.start(), "bisa nyala lagi setelah hidup");
  ctx.options.controls.freeLockKey = false; fl.update(16); ok(!fl.on, "dinonaktifkan di Controls: mode mati");
  ok(!fl.start(), "dinonaktifkan: start ditolak");
  fl.dispose();
}
{
  // saling meniadakan dengan Free Cam
  const ctx = mkCtx();
  const move = { forward: false, back: false, left: false, right: false, jump: false, down: false, sneak: false, sprint: false, flyToggle: false, consumeFlyToggle() { return false; } };
  Object.assign(ctx, { move, chat: { system() {} }, world: { get: () => null } });
  ctx.freecam = new FreeCam(ctx);
  ok(ctx.freecam.start() && ctx.camera.mode === PM.FREE, "Free Cam nyala");
  ok(ctx.freelock.start() && !ctx.freecam.on && ctx.camera.mode === PM.FREE_LOOK && ctx.freelock.on, "Free Lock nyala: Free Cam dimatikan");
  ok(ctx.freecam.start() && !ctx.freelock.on && ctx.camera.mode === PM.FREE, "Free Cam nyala: Free Lock dimatikan");
  ctx.freecam.stop(); ok(ctx.camera.mode === PM.FIRST_PERSON, "kembali ke orang pertama");
}

// --- Opsi + layar + tombol ---
{
  const c = OptionSchema.controls;
  ok(c.freeLockKey.def === true && c.freeLockDistance.def === 2, "skema: Free Lock ON, jarak 2");
  ok(c.freeLockDistance.check(9) === 5 && c.freeLockDistance.check(0) === 0.5, "skema: jarak 0,5 - 5");
  ok(PAGES.freelock && PAGES.freelock.screen === "controls-freelock", "halaman Free Lock terdaftar");
  const link = ENTRIES.find(e => e.id === "page-freelock");
  ok(link && link.label === "Free Lock...", "tautan 'Free Lock...' di layar Controls");
  const es = pageEntries("freelock"), sl = es.find(e => e.kind === "slider");
  ok(es.length === 3 && sl && sl.min === 5 && sl.max === 50, "halaman: slider jarak + 360 + toggle");
  ok(OptionSchema.controls.free360.def === false && pageEntries("freecam").some(e => e.id === "freecam360") && es.some(e => e.id === "freelock360"), "opsi 360 Rotation (bawaan OFF) ada di halaman Free Camera dan Free Lock");
  const o = { controls: { freeLockDistance: 2 } };
  ok(sl.get(o) === 20 && sl.format(20) === "Camera Distance: 2.0 blocks", "slider: 2,0 blok");
  sl.set(o, 50); ok(o.controls.freeLockDistance === 5 && sl.format(50) === "Camera Distance: 5.0 blocks", "slider: maksimum 5,0 blok");
  ok(!es.some(e => /sens/i.test(e.id)), "tidak ada pengaturan sensitivitas sendiri");
  const act = ACTIONS.find(a => a.id === "freeLock");
  ok(act && act.def[0] === "F4" && act.off({ options: { controls: { freeLockKey: false } } }), "keyboard F4 + ditelan saat dinonaktifkan");
  let called = 0; act.down({ freelock: { toggle: () => called++ } }); ok(called === 1, "F4 memanggil toggle");
}
{
  const { default: bar } = await import(P + "screens/hud/controls/top-bar.js");
  const b = bar.find(d => d.id === "freelock"), p = bar.find(d => d.id === "perspective");
  ok(b && b.icon === "freelock" && b.alt === "freelock_on", "tombol HUD Free Lock + ikon aktif");
  ok(b.offsetPx[0] === p.offsetPx[0] + 34 && !bar.some(d => d.id === "freeview"), "tombol tepat di kanan F5; tidak ada tombol Free View");
  ok(!b.isVisible({ options: { controls: { freeLockKey: false } } }) && b.isVisible({ options: { controls: {} } }), "tombol hilang saat dinonaktifkan");
  ok(b.altWhen({ freelock: { on: true } }) && !b.altWhen({ freelock: { on: false } }), "ikon berganti saat aktif");
}

// --- Kemiringan (roll) ---
{
  const { RollTwist } = await import(P + "features/freelock/roll-twist.js");
  const cam = new Camera(70); cam.smoothScale = 0; cam.follow([0, 0, 0], 1.62);
  cam.rotateTilt(1); ok(cam.tilt === 0, "roll: tanpa mode Free Cam / Free Lock tidak berpengaruh");
  cam.enterFree(); cam.rotateTilt(1); ok(cam.tilt === 0, "roll: 360 OFF -> tidak bisa miring");
  cam.full360 = true; cam.rotateTilt(0.5); ok(near(cam.tilt, 0.5), "roll: 360 ON -> miring");
  cam.update(1.5); const m1 = cam.viewMatrix.slice(); cam.clearTilt(); cam.update(1.5);
  ok(Math.abs(m1[1] - cam.viewMatrix[1]) > 0.1, "roll mengubah matriks view (kamera miring)");
  cam.tiltKeys[1] = true; cam.smoothTilt(500); ok(cam.tilt > 0.5, "tombol Roll Right memiringkan");
  cam.tiltKeys[1] = false; cam.resetTilt(); cam.smoothTilt(16); ok(cam.tilt === 0, "Reset Roll: tegak lagi");
  cam.rotateTilt(1); cam.full360 = false; cam.smoothTilt(16); ok(cam.tilt === 0, "360 dimatikan: kembali tegak");
  cam.full360 = true; cam.rotateTilt(1); cam.exitFree(); ok(cam.tilt === 0, "keluar Free Cam: roll dibersihkan");
  cam.enterLook(2); cam.rotateTilt(1); ok(near(cam.tilt, 1), "Free Lock: bisa miring"); cam.update(1.5);
  const eye = Math.hypot(cam.position[0], cam.position[1] - 1.62, cam.position[2]); ok(near(eye, 2, 1e-3), "Free Lock miring: jarak orbit tetap");
  cam.exitLook(); ok(cam.tilt === 0, "keluar Free Lock: roll dibersihkan");

  // gestur dua jari
  const L = {}, canvas = { addEventListener: (t, f) => { L[t] = f; }, removeEventListener() {} };
  const c = mkCtx(); c.options.controls.free360 = true; c.look = { suspended: false }; c.touch = { cancel() { c.cancelled = true; } }; c.zoom = { active: false };
  const tw = new RollTwist(canvas, c);
  const T = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
  L.touchstart({ changedTouches: [T(1, 0, 0), T(2, 10, 0)] });
  ok(!tw.on, "dua jari tanpa Free Lock: bukan twist");
  L.touchend({ changedTouches: [T(1, 0, 0), T(2, 10, 0)] });
  c.freelock.start(); c.camera.smoothScale = 0;
  L.touchstart({ changedTouches: [T(1, 0, 0), T(2, 10, 0)] });
  ok(tw.on && c.look.suspended && c.cancelled, "Free Lock + 360 ON: dua jari = twist, geser kamera dibekukan");
  L.touchmove({ changedTouches: [T(2, 0, 10)] });   // garis jari berputar 90 derajat searah jarum jam (layar: y ke bawah)
  ok(near(c.camera.tilt, -Math.PI / 2, 1e-3), "putar jari 90 derajat = miring 90 derajat");
  L.touchend({ changedTouches: [T(2, 0, 10)] });
  ok(!tw.on && !c.look.suspended, "jari diangkat: twist selesai");
  c.options.controls.free360 = false; L.touchstart({ changedTouches: [T(3, 0, 0), T(4, 5, 0)] });
  ok(!tw.on, "360 OFF: twist tidak jalan");
  tw.dispose();
  const act = ACTIONS.filter(a => /^roll/.test(a.id)); ok(act.length === 3 && act.map(a => a.def[0]).join() === "KeyZ,KeyV,KeyB", "keyboard: Z / V roll, B reset");
}

// --- Label nama ikut miring ---
{
  const { labelCenter, labelRot } = await import(P + "features/player/nametag/nametag-math.js");
  const cam = new Camera(70); cam.smoothScale = 0; cam.full360 = true;
  cam.follow([5, 0, 5], 1.62); cam.enterFree(); cam.free.pos = [5, 6, 9]; cam.free.pitch = cam.free.tPitch = 0.9; cam.update(1.5);
  ok(cam.viewTilt === 0, "tanpa kemiringan: viewTilt 0");
  const v0 = cam.viewMatrix, f = (v, y) => labelCenter([0, 0, 0], v, 5, y, 5);
  const off0 = [f(v0, 2.2)[0] - f(v0, 1)[0], f(v0, 2.2)[1] - f(v0, 1)[1]];
  cam.rotateTilt(0.7); cam.update(1.5);
  ok(near(cam.viewTilt, 0.7), "viewTilt = kemiringan kamera");
  const v1 = cam.viewMatrix, off1 = [f(v1, 2.2)[0] - f(v1, 1)[0], f(v1, 2.2)[1] - f(v1, 1)[1]], c = Math.cos(0.7), s = Math.sin(0.7);
  ok(near(off1[0], c * off0[0] - s * off0[1], 1e-3) && near(off1[1], s * off0[0] + c * off0[1], 1e-3), "posisi label di atas kepala ikut berputar bersama dunia");
  const r = labelRot([0, 0], cam.viewTilt); ok(near(r[0], c) && near(r[1], s), "kotak label diputar sebesar kemiringan kamera");
  ok(labelRot([0, 0], 0).join() === "1,0" && labelRot([0, 0], undefined).join() === "1,0", "tanpa kemiringan: tidak diputar");
  const { NametagShader: N } = await import(P + "shaders/VulkanGL-v1.0/nametag.js");
  ok(/u_rot/.test(N.vertex), "shader memakai u_rot");
  cam.exitFree(); cam.update(1.5); ok(cam.viewTilt === 0, "keluar Free Cam: label tidak diputar");
}

console.log(fails ? `\n${fails} GAGAL` : "\nsemua lulus");
process.exit(fails ? 1 : 0);
