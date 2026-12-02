import { pickBlock } from "../blocks/pick-block.js";
import { dropHeld } from "../../screens/inventory/drop-out.js";

// Semua aksi keyboard + mouse yang bisa diatur pemain (layar Controls > Keyboard & Mouse). Tombol baru = tambah satu objek.
//   id       kunci penyimpanan        label   nama di layar          def   kombinasi bawaan (lihat combo.js); beberapa = semuanya berlaku
//   hold     true = aktif selama tombol ditahan (down saat ditekan, up saat dilepas); false = sekali per tekan (hanya down)
//   any      true = juga berlaku saat inventory/menu terbuka (mis. E menutup inventory); bawaan hanya saat bermain
//   typing   true = juga berlaku saat kolom teks (chat, pencarian) sedang fokus (mis. F3)
//   off      (ctx) => true bila aksi dinonaktifkan di layar Controls (F1/F2/F3/F5): tombol ditelan tanpa menjalankan aksi
//   down(ctx, input, event) / up(ctx, input)   input = DesktopInput
// Hanya Esc (menu jeda) yang tetap dan tidak bisa diubah. F3 dan tombol layar Debug Options bisa diatur seperti aksi lain.
const SPRINT_DOUBLE_MS = 300;   // tekan maju 2x cepat = lari
const dirs = (c, i) => i.dirs();
const chat = params => (c, i) => { if (c.screens.has("sleep")) return; c.screens.push("chat", params); if (i.locked) document.exitPointerLock(); };
// off: true = aksi dinonaktifkan di Controls (options.controls[key] === false); tombolnya tetap ditelan oleh BindDispatch
const off = key => c => !!(c.options && c.options.controls && c.options.controls[key] === false);
const move = (id, label, key) => ({ id, label, def: [key], hold: true, down: dirs, up: dirs });

export const ACTIONS = Object.freeze([
  Object.assign(move("forward", "Move Forward", "KeyW"), {
    down: (c, i) => {
      const now = performance.now();
      if (now - i.lastW < SPRINT_DOUBLE_MS && !c.move.sprint) c.move.toggleSprint();
      i.lastW = now;
      i.dirs();
    }
  }),
  move("back", "Move Backward", "KeyS"),
  move("left", "Strafe Left", "KeyA"),
  move("right", "Strafe Right", "KeyD"),
  { id: "jump", label: "Jump / Fly Up", def: ["Space"], hold: true, down: c => c.move.pressJump(), up: c => c.move.releaseJump() },
  { id: "sneak", label: "Sneak / Fly Down", def: ["ShiftLeft", "ShiftRight"], hold: true, down: c => { c.move.sneak = true; }, up: c => { c.move.sneak = false; } },
  { id: "sprint", label: "Toggle Sprint", def: ["KeyR"], down: c => c.move.toggleSprint() },
  { id: "fly", label: "Toggle Flight", def: ["KeyF"], down: c => c.move.requestFly() },
  { id: "attack", label: "Attack / Destroy", def: ["Mouse0"], hold: true, down: c => c.touch.pressMouse(), up: c => c.touch.releaseMouse() },
  { id: "use", label: "Use Item / Place Block", def: ["Mouse2"], down: c => c.touch.queueAttack() },
  { id: "pick", label: "Pick Block", def: ["Mouse1"], down: c => pickBlock(c) },
  { id: "drop", label: "Drop Item", def: ["KeyQ"], down: c => dropHeld(c, false) },
  { id: "dropAll", label: "Drop Whole Stack", def: ["Alt+KeyQ"], down: c => dropHeld(c, true) },
  { id: "swap", label: "Swap Hands", def: ["KeyX"], down: c => { if (!c.player.spectator && !c.player.dead) c.inventory.swapOffhand(); } },
  { id: "inventory", label: "Open Inventory", def: ["KeyE"], any: true, down: (c, i, e) => i.toggleInventory(e) },
  { id: "chat", label: "Open Chat", def: ["KeyT", "Enter"], down: chat() },
  { id: "command", label: "Open Command", def: ["Slash"], down: chat({ text: "/" }) },
  { id: "perspective", label: "Change Perspective", def: ["F5"], off: off("f5Key"), down: c => c.camera.cyclePerspective() },
  // Free Lock (F4): kamera mengorbit karakter, kepala / arah karakter tetap (sama dengan tombol Free Lock di samping F5). Menyalakan Free Lock mematikan Free Cam.
  { id: "freeLock", label: "Free Lock", def: ["F4"], off: off("freeLockKey"), down: c => c.freelock.toggle() },
  // Kemiringan kamera (roll) Free Cam / Free Lock: hanya saat Controls > 360 Rotation ON. Tahan = miring; Reset Roll = tegak lagi. (Sentuh: putar dua jari di layar.)
  { id: "rollLeft", label: "Roll Camera Left", def: ["KeyZ"], hold: true, down: c => c.camera.setTiltKey(0, true), up: c => c.camera.setTiltKey(0, false) },
  { id: "rollRight", label: "Roll Camera Right", def: ["KeyV"], hold: true, down: c => c.camera.setTiltKey(1, true), up: c => c.camera.setTiltKey(1, false) },
  { id: "rollReset", label: "Reset Camera Roll", def: ["KeyB"], down: c => c.camera.resetTilt() },
  // Zoom: tahan = zoom in (animasi), lepas = zoom out; roda mouse sambil menahan = skala (DesktopInput.wheel)
  { id: "zoom", label: "Zoom", def: ["KeyC"], hold: true, down: c => c.zoom.setHeld(true), up: c => c.zoom.setHeld(false) },
  // F1 / F2 seperti Minecraft Java: sembunyikan HUD, screenshot layar (PNG diunduh; lihat features/capture). any + typing: jalan di screen/kolom teks mana pun (dan F1 tidak membuka bantuan peramban).
  { id: "hideHud", label: "Hide HUD", def: ["F1"], any: true, typing: true, off: off("f1Key"), down: c => c.hudVis.toggle() },
  { id: "screenshot", label: "Take Screenshot", def: ["F2"], any: true, typing: true, off: off("f2Key"), down: c => c.shot.request() },
  // Cinematic Camera (F8 seperti smooth camera Minecraft lama): kamera dihaluskan + black bar film; kecepatan di Controls. Jalan di screen mana pun.
  { id: "cinematic", label: "Cinematic Camera", def: ["F8"], any: true, off: off("cinematicKey"), down: c => c.cinematic.toggle() },
  // Free Cam (F9): tekan sebentar = Free Cam -> Lock Position -> Normal (bergilir), tahan lama = kunci / lepas kunci posisi kamera (sama dengan tombol Cam). Jalan di screen mana pun.
  { id: "freecam", label: "Free Cam", def: ["F9"], hold: true, any: true, off: off("freeCamKey"), down: c => c.freecam.press(), up: c => c.freecam.release() },
  // Layar F3: tekan sebentar = nyala/mati, tahan = layar Debug Options. Tombol Debug Options ditekan SAMBIL menahan tombol Debug (bawaan F3 + F6).
  { id: "debug", label: "Debug Screen", def: ["F3"], hold: true, any: true, typing: true, off: off("f3Key"), down: c => c.debug.pressF3(c), up: c => c.debug.releaseF3() },
  { id: "debugOptions", label: "Debug Options", def: ["F6"], any: true, typing: true, down: c => { if (c.debug.held) c.debug.openOptions(c); } },
  ...Array.from({ length: 9 }, (_, n) => ({
    id: "slot" + (n + 1), label: "Hotbar Slot " + (n + 1), def: ["Digit" + (n + 1)],
    down: c => { if (!c.player.spectator) c.inventory.select(n); }
  }))
]);
