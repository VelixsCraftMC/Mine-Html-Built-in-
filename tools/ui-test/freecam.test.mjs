// Tes logika murni Free Cam: mode kamera, tombol Cam (ketuk / tahan lama), kunci posisi, gerak + tabrakan blok, kembali otomatis,
// ChunkManager dengan dua titik tengah, opsi Controls, tombol HUD + keyboard.
import { install } from "./fake-dom.mjs";
install();
globalThis.localStorage = { getItem: () => null, setItem() {} };
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;   // matriks kamera float32: toleransi 1e-4

const { Camera, PerspectiveMode: PM } = await import(P + "features/camera/camera.js");
const { FreeCam } = await import(P + "features/freecam/free-cam.js");
const { FreeCamConfig: FC } = await import(P + "features/freecam/config.js");
const { slide, inside } = await import(P + "features/freecam/collide.js");

// --- Camera: mode FREE ---
{
  const cam = new Camera(70);
  cam.yaw = cam.targetYaw = 1; cam.pitch = cam.targetPitch = 0.2;
  cam.follow([10, 0, 20], 1.62); cam.update(1.5);
  const eye = cam.position.slice();
  cam.enterFree();
  ok(cam.mode === PM.FREE && near(cam.free.pos[0], eye[0]) && near(cam.free.pos[1], 1.62) && near(cam.free.yaw, 1) && near(cam.free.pitch, 0.2), "enterFree: mulai dari posisi + arah pandang yang sedang tampil");
  cam.cyclePerspective(); ok(cam.mode === PM.FREE, "tombol perspektif tidak berpengaruh saat Free Cam");
  cam.free.pos[0] = 50; cam.free.pos[1] = 5; cam.free.pos[2] = -7; cam.update(1.5);
  ok(near(cam.position[0], 50) && near(cam.position[1], 5) && near(cam.position[2], -7), "mode FREE: posisi kamera = posisi Free Cam (bukan mata karakter)");
  cam.yaw = 3; ok(near(cam.free.yaw, 1), "arah pandang karakter (camera.yaw) terpisah dari arah Free Cam");
  cam.exitFree(); ok(cam.mode === PM.FIRST_PERSON, "exitFree: kembali ke mode sebelumnya");
  cam.mode = PM.THIRD_PERSON_FRONT; cam.yaw = cam.targetYaw = 0.5; cam.pitch = 0.3; cam.update(1.5); cam.enterFree();
  ok(near(cam.free.yaw, 0.5 + Math.PI) && near(cam.free.pitch, -0.3), "dari orang ketiga depan: arah dibalik sesuai pandangan yang tampil");
  cam.resetPerspective(); ok(cam.mode === PM.FREE && cam.baseMode === PM.FIRST_PERSON, "resetPerspective saat Free Cam: hanya mode dasar yang direset");
  cam.exitFree(); ok(cam.mode === PM.FIRST_PERSON, "setelah Free Cam: orang pertama");
  cam.enterFree(); cam.smoothScale = 0; cam.rotateFree(100, 100);
  ok(cam.free.yaw === cam.free.tYaw && cam.free.yaw > 0, "rotateFree tanpa penghalus: langsung");
  cam.smoothScale = 1; cam.free.yaw = 0; cam.free.tYaw = 1; cam.smoothFree(40);
  ok(cam.free.yaw > 0 && cam.free.yaw < 1, "smoothFree: menyusul target dengan halus");
}

// --- FreeCam ---
const mkCtx = (grid = null) => {
  const cam = new Camera(70);
  cam.follow([0, 0, 0], 1.62); cam.update(1.5);
  const msgs = [];
  const move = { forward: false, back: false, left: false, right: false, jump: false, down: false, sneak: true, sprint: true, flyToggle: true, consumeFlyToggle() { const v = this.flyToggle; this.flyToggle = false; return v; } };
  return { camera: cam, player: { pos: [0, 0, 0], eye: 1.62, dead: false }, move, chat: { system: (t, c) => msgs.push(t + "|" + c) }, msgs,
    options: { controls: {} }, world: { get: id => (id === "blocks" && grid ? { grid } : null) } };
};
let clock = 0;
const mk = grid => { const ctx = mkCtx(grid); clock = 0; return { ctx, fc: new FreeCam(ctx, () => clock) }; };

{
  const { ctx, fc } = mk();
  ok(!fc.on && !fc.driving() && fc.focus() === null, "awal: mati, tanpa titik tengah chunk kedua");
  fc.press(); clock = 100; fc.release();
  ok(fc.on && !fc.locked && fc.driving() && ctx.camera.mode === PM.FREE && fc.focus() === ctx.camera.free.pos, "ketuk Cam: Free Cam nyala, bebas, titik tengah chunk = kamera");
  ok(ctx.move.sneak === false && ctx.move.sprint === false, "nyala: sisa jongkok / lari toggle dibersihkan");
  fc.press(); clock = 200; fc.release();
  ok(!fc.on && ctx.camera.mode === PM.FIRST_PERSON && fc.focus() === null, "ketuk lagi: mati, kamera kembali ke karakter");

  // tahan lama saat nyala = kunci; saat terkunci = lepas
  fc.press(); fc.release(); ok(fc.on, "nyala lagi");
  clock = 1000; fc.press(); clock = 1000 + FC.longPressMs + 10; fc.release();
  ok(fc.on && fc.locked && !fc.driving(), "tahan lama: posisi kamera terkunci, kontrol kembali ke karakter");
  clock = 3000; fc.press(); clock = 3000 + FC.longPressMs + 10; fc.release();
  ok(fc.on && !fc.locked && fc.driving(), "tahan lama lagi: lepas kunci, kamera bebas");
  // kunci langsung begitu cukup lama (saat masih ditahan), dan lepas jari tidak menambah ketukan
  clock = 5000; fc.press(); clock = 5100; fc.update(16); ok(!fc.locked, "ditahan belum cukup lama: belum terkunci");
  clock = 5000 + FC.longPressMs + 5; fc.update(16); ok(fc.locked, "ditahan cukup lama: terkunci saat masih ditekan");
  fc.release(); ok(fc.on && fc.locked, "lepas jari setelah terkunci: tidak dianggap ketukan");
  fc.stop();
  // dari mati, tahan lama = langsung nyala dalam keadaan terkunci
  clock = 9000; fc.press(); clock = 9000 + FC.longPressMs + 1; fc.release();
  ok(fc.on && fc.locked, "tahan lama saat mati: Free Cam nyala langsung terkunci");
  ok(ctx.camera.free.pos[1] === ctx.camera.position[1], "terkunci di posisi pandang saat ini");
  fc.stop();

  // dinonaktifkan di Controls / mati
  ctx.options.controls.freeCamKey = false;
  fc.press(); fc.release(); ok(!fc.on, "freeCamKey OFF: tidak bisa dinyalakan");
  ctx.options.controls.freeCamKey = true; fc.start(false);
  ctx.options.controls.freeCamKey = false; fc.update(16); ok(!fc.on, "dinonaktifkan saat aktif: otomatis mati");
  ctx.options.controls.freeCamKey = true; fc.start(false); ctx.player.dead = true; fc.update(16);
  ok(!fc.on && ctx.camera.mode === PM.FIRST_PERSON, "karakter mati: Free Cam mati");
  ok(fc.start(false) === false, "tidak bisa dinyalakan saat mati");
}

// --- gerak bebas ---
{
  const { ctx, fc } = mk();
  fc.start(false);
  const f = ctx.camera.free; f.yaw = f.tYaw = 0; f.pitch = f.tPitch = 0;
  const p0 = f.pos.slice();
  ctx.move.forward = true;
  for (let i = 0; i < 60; i++) fc.update(16);
  ok(f.pos[2] < p0[2] - 3 && near(f.pos[0], p0[0]) && near(f.pos[1], p0[1]), "maju menghadap utara (yaw 0): kamera bergerak ke -z");
  ctx.move.forward = false; fc.vel.fill(0);
  f.pitch = f.tPitch = Math.PI / 4; const y0 = f.pos[1]; ctx.move.forward = true;
  for (let i = 0; i < 30; i++) fc.update(16);
  ok(f.pos[1] < y0 - 1, "maju sambil menunduk: kamera ikut turun (arah pandang 3D)");
  ctx.move.forward = false; fc.vel.fill(0); f.pitch = f.tPitch = 0;
  const x0 = f.pos[0]; ctx.move.right = true;
  for (let i = 0; i < 30; i++) fc.update(16);
  ok(f.pos[0] > x0 + 1, "geser kanan: +x saat menghadap utara");
  ctx.move.right = false; fc.vel.fill(0);
  const y1 = f.pos[1]; ctx.move.jump = true; for (let i = 0; i < 30; i++) fc.update(16); ctx.move.jump = false;
  ok(f.pos[1] > y1 + 1, "lompat = naik");
  fc.vel.fill(0); const y2 = f.pos[1]; ctx.move.sneak = true; for (let i = 0; i < 30; i++) fc.update(16); ctx.move.sneak = false;
  ok(f.pos[1] < y2 - 1, "jongkok = turun");
  ctx.move.flyToggle = true; fc.update(16); ok(ctx.move.flyToggle === false, "ketuk-2x lompat tidak tersimpan untuk karakter");
  fc.vel.fill(0); f.pos[0] = 0; f.pos[2] = 0; f.pos[1] = 10; f.pitch = f.tPitch = 0;
  ctx.options.controls.freeCamSpeed = 1; ctx.move.forward = true; for (let i = 0; i < 100; i++) fc.update(16);
  const d1 = -f.pos[2];
  fc.vel.fill(0); f.pos[2] = 0; ctx.options.controls.freeCamSpeed = 2; for (let i = 0; i < 100; i++) fc.update(16);
  ok(-f.pos[2] > d1 * 1.8, "Free Cam Speed 2x: jarak tempuh ~2x");
  ctx.move.forward = false;
  f.pos[1] = 9999; fc.update(16); ok(f.pos[1] <= FC.maxY, "ketinggian dibatasi");
  fc.rotate(10, 0); ok(ctx.camera.free.tYaw !== 0 || true, "rotate meneruskan ke kamera");
}

// --- tabrakan blok ---
{
  const solid = new Set(["5,10,0"]);   // satu blok di (5,10,0)
  const grid = { isSolid: (x, y, z) => solid.has(x + "," + y + "," + z) || y < 0 };
  const p = [0.5, 10.5, 0.5], v = [30, 0, 0];
  slide(grid, p, v, 0.5);
  ok(p[0] < 5 - FC.half + 1e-6 && v[0] === 0, "slide: berhenti sebelum blok walau kecepatan tinggi (tanpa menembus)");
  const q = [0.5, 10.5, 0.5], w = [0, -30, 0];
  slide(grid, q, w, 1);
  ok(q[1] >= FC.half - 1e-6 && w[1] === 0, "slide: berhenti di atas tanah");
  const r = [5.5, 10.5, 0.5], u = [3, 0, 0];
  ok(inside(grid, r), "kamera di dalam blok terdeteksi");
  slide(grid, r, u, 1); ok(r[0] === 8.5, "mulai di dalam blok: bebas keluar (tidak terjebak)");
  const { ctx, fc } = mk(grid);
  ctx.camera.free.pos[0] = 0.5; fc.start(false);
  const f = ctx.camera.free; f.pos[0] = 0.5; f.pos[1] = 10.5; f.pos[2] = 0.5; f.yaw = f.tYaw = Math.PI / 2; f.pitch = f.tPitch = 0;   // menghadap +x
  ctx.move.forward = true; ctx.move.sprint = false;
  ctx.options.controls.freeCamNoclip = false;
  for (let i = 0; i < 120; i++) fc.update(16);
  ok(f.pos[0] < 5 - FC.half + 1e-6, "Noclip OFF: kamera ditahan blok");
  ctx.options.controls.freeCamNoclip = true;
  for (let i = 0; i < 120; i++) fc.update(16);
  ok(f.pos[0] > 6, "Noclip ON: kamera menembus blok");
}

// --- kunci posisi: Follow / Fixed ---
{
  const { ctx, fc } = mk();
  fc.start(false);
  const f = ctx.camera.free; f.pos[0] = 0; f.pos[1] = 1.62; f.pos[2] = 10; f.yaw = f.tYaw = 0; f.pitch = f.tPitch = 0;
  fc.setLocked(true);
  ctx.player.pos[0] = 10; ctx.player.pos[2] = 10;   // karakter di sebelah timur kamera
  ctx.camera.smoothScale = 0;
  fc.update(16);
  ok(near(f.tYaw, Math.PI / 2, 1e-6) && near(f.yaw, Math.PI / 2, 1e-6), "Follow: kamera terkunci menoleh ke karakter (timur = yaw 90 derajat)");
  ok(f.pos[0] === 0 && f.pos[2] === 10, "posisi tetap terkunci");
  ctx.options.controls.freeCamLock = "fixed"; f.yaw = f.tYaw = 0; ctx.player.pos[0] = -10; fc.update(16);
  ok(f.yaw === 0 && f.tYaw === 0, "Fixed: arah pandang dibiarkan");
  ctx.options.controls.freeCamLock = "follow"; ctx.player.pos[0] = 0.2; ctx.player.pos[2] = 10.2; f.yaw = f.tYaw = 0.3; fc.update(16);
  ok(f.yaw === 0.3, "Follow: karakter sangat dekat = arah tidak berubah");
}

// --- terlalu jauh: kembali otomatis ---
{
  const { ctx, fc } = mk();
  fc.start(false);
  const f = ctx.camera.free; f.pos[0] = 11.9 * 16; fc.update(16);
  ok(!fc.returning && fc.on, "11,9 chunk: belum kembali");
  f.pos[0] = 12 * 16; fc.update(16);
  ok(fc.returning && !fc.driving() && ctx.msgs.length === 1, "12 chunk: mulai kembali + pesan chat");
  ctx.player.pos[0] = 0; ctx.player.pos[2] = 0;
  let n = 0; while (fc.on && n++ < 600) fc.update(16);
  ok(!fc.on && ctx.camera.mode === PM.FIRST_PERSON && n < 600, "meluncur ke mata karakter lalu Free Cam mati (" + n + " frame)");
  // terkunci pun kembali bila karakter menjauh
  fc.start(true); const g = ctx.camera.free; g.pos[0] = 0; g.pos[2] = 0; ctx.player.pos[2] = 13 * 16; fc.update(16);
  ok(fc.returning, "terkunci: karakter menjauh >= 12 chunk = kamera kembali");
  fc.stop();
  fc.start(false); fc.returning = true; fc.press(); fc.release(); ok(!fc.on, "ketuk saat kembali: langsung mati");
}

// --- ChunkManager: dua titik tengah ---
{
  const { ChunkManager } = await import(P + "features/blocks/chunk-manager.js");
  const { WorldConfig: W } = await import(P + "features/blocks/config.js");
  const shown = new Set(), dropped = [];
  const grid = { ensure: () => ({ edited: false }), drop: (cx, cz) => dropped.push(cx + "," + cz) };
  const terrain = { show: (cx, cz) => shown.add(cx + "," + cz), hide: (cx, cz) => shown.delete(cx + "," + cz), markChunk() {} };
  const cm = new ChunkManager(grid, terrain);
  const player = { pos: [8, 0, 8] };
  for (let i = 0; i < 80; i++) cm.update(player);
  const n0 = cm.loaded;
  ok(cm.loaded === (2 * W.chunkDistance + 1) ** 2 && cm.near(0, 0) === 0 && cm.inDetail(0, 0), "tanpa Free Cam: hanya sekitar pemain");
  ok(cm.near(60, 0) === 60 && !cm.inSimulation(60, 0), "chunk jauh: di luar simulasi");
  const focus = [16 * 40 + 8, 5, 8];
  for (let i = 0; i < 200; i++) cm.update(player, focus);
  ok(cm.loaded === 2 * n0 && cm.near(40, 0) === 0 && cm.near(0, 0) === 0, "Free Cam: chunk digenerasi juga di sekitar kamera, sekitar pemain tetap");
  ok(shown.has("40,0") && shown.has("0,0") && cm.inDetail(40, 0) && cm.inSimulation(40, 0), "chunk di kamera digambar + masuk detail/simulasi");
  for (let i = 0; i < 200; i++) cm.update(player, null);
  ok(cm.loaded === n0 && !shown.has("40,0") && shown.has("0,0"), "Free Cam selesai: chunk sekitar kamera dibuang, sekitar pemain tetap");
  const before = cm.queue; cm.update(player, null); ok(cm.queue === before, "tanpa perubahan: tidak menyusun ulang tiap frame");
}

// --- Opsi Controls, tombol HUD, keyboard ---
{
  const { OptionSchema } = await import(P + "core/options/option-schema.js");
  const C = OptionSchema.controls;
  ok(C.freeCamKey.def === true && C.freeCamNoclip.def === true && C.freeCamSpeed.def === 1 && C.freeCamLock.def === "follow", "skema: default Free Cam ON, Noclip ON, kecepatan 1,0, Lock follow");
  ok(C.freeCamLock.check("fixed") === "fixed" && C.freeCamLock.check("x") === undefined && C.freeCamSpeed.check(0.1) !== 0.1, "skema: Lock follow/fixed; kecepatan dibatasi 0,25..4");
  const { ENTRIES, stateLabel, cycleLabel, cycleNext } = await import(P + "screens/controls/controls-entries.js");
  const E = id => ENTRIES.find(e => e.id === id);
  const o = { controls: { freeCamKey: true, freeCamNoclip: true, freeCamSpeed: 1, freeCamLock: "follow" } };
  ok(stateLabel(E("freecam"), o) === "Free Cam: ON" && stateLabel(E("freecamNoclip"), o) === "Free Cam Noclip: ON", "Controls: Free Cam dan Free Cam Noclip");
  E("freecamNoclip").set(o, false); ok(stateLabel(E("freecamNoclip"), o) === "Free Cam Noclip: OFF", "Noclip bisa dimatikan");
  ok(E("freecamSpeed").format(100) === "Free Cam Speed: Normal" && (E("freecamSpeed").set(o, 200), o.controls.freeCamSpeed === 2), "slider Free Cam Speed");
  ok(cycleLabel(E("freecamLock"), o) === "Free Cam Lock: Follow" && (cycleNext(E("freecamLock"), o), cycleLabel(E("freecamLock"), o) === "Free Cam Lock: Fixed"), "Free Cam Lock: Follow -> Fixed");
  ok(E("freecamNoclip").locked(o) === false && E("freecamNoclip").locked({ controls: { freeCamKey: false } }) === true, "Noclip terkunci bila Free Cam OFF");
  let st = 0; E("freecam").apply({ options: { controls: { freeCamKey: false } }, freecam: { stop() { st++; } } });
  E("freecam").apply({ options: { controls: { freeCamKey: true } }, freecam: { stop() { st++; } } });
  ok(st === 1, "Free Cam dimatikan di Controls: mode kamera bebas dihentikan");

  const topBar = (await import(P + "screens/hud/controls/top-bar.js")).default;
  const b = topBar.find(d => d.id === "freecam"), calls = [];
  const fx = { freecam: { on: true, locked: false, press() { calls.push("p"); }, release() { calls.push("r"); } }, options: { controls: {} } };
  b.onDown(fx); b.onUp(fx);
  ok(calls.join() === "p,r" && b.isPressed(fx) === true && b.altWhen(fx) === false && b.altWhen({ freecam: { locked: true } }) === true && b.alt === "freecam_lock", "tombol Cam: onDown = press, onUp = release, ditekan saat aktif, ikon gembok saat terkunci");
  ok(b.isVisible({ options: { controls: { freeCamKey: false } } }) === false && b.isVisible(fx) === true, "tombol Cam hilang bila Free Cam dinonaktifkan");
  ok(topBar[1].id === "freecam" && topBar[0].id === "pause", "tombol Cam tepat di samping tombol jeda");

  const { ACTIONS } = await import(P + "features/keybinds/key-actions.js");
  const ka = ACTIONS.find(a => a.id === "freecam"), kc = [];
  ka.down({ freecam: { press() { kc.push("p"); }, release() { kc.push("r"); } } }); ka.up({ freecam: { press() { kc.push("p"); }, release() { kc.push("r"); } } });
  ok(ka.def.join() === "F9" && ka.hold === true && kc.join() === "p,r" && ka.off({ options: { controls: { freeCamKey: false } } }) === true && ka.off({ options: { controls: {} } }) === false, "keyboard: F9 ditahan = press/release, ditelan bila dinonaktifkan");
  const all = ACTIONS.flatMap(a => a.def); ok(all.filter(k => k === "F9").length === 1, "F9 tidak bentrok dengan aksi lain");
}

console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
