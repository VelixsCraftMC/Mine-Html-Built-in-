import { WebGLContext } from "../shaders/RenderVulkan/webgl-context.js";
import { TouchLook } from "../core/input/touch-look.js";
import { TouchAction } from "../core/input/touch-action.js";
import { DesktopInput } from "../core/input/desktop-input.js";
import { Camera } from "../features/camera/camera.js";
import { MoveInput } from "../features/movement/move-input.js";
import { PlayerState } from "../features/movement/player-state.js";
import { AirborneGate } from "../features/movement/air-gate.js";
import { Inventory } from "../features/inventory/inventory.js";
import { ChatLog } from "../features/chat/chat-log.js";
import { WorldClock } from "../features/time/world-clock.js";
import { WeatherState } from "../features/weather/weather-state.js";
import { DebugState } from "../features/debug/debug-state.js";
import { DeathState } from "../features/death/death-state.js";
import { Vitals } from "../features/survival/vitals.js";
import { TitleBar } from "../features/titlebar/title-bar.js";
import { SleepState } from "../features/bed/sleep.js";
import { SkinProfile } from "../features/skin/skin-profile.js";
import { Options } from "../core/options/options.js";
import { applyGpuDefaults } from "../core/platform/gpu-profile.js";
import { PerfStats } from "../core/platform/perf-stats.js";
import { VideoSettings } from "../features/video/video-settings.js";
import { KeyBinds } from "../features/keybinds/keybinds.js";
import { HudVisibility } from "../features/capture/hud-visibility.js";
import { Screenshot } from "../features/capture/screenshot.js";
import { CinematicCamera } from "../features/cinematic/cinematic-camera.js";
import { FreeCam } from "../features/freecam/free-cam.js";
import { FreeLock } from "../features/freelock/free-lock.js";
import { RollTwist } from "../features/freelock/roll-twist.js";
import { Zoom } from "../features/zoom/zoom.js";

const FOV_DEG = 70;

// Konteks bersama yang dioper ke semua screen dan layer. Hanya berisi layanan inti; world dan screens
// dipasang oleh app setelah dibuat.
//   options  option.json yang sudah divalidasi     glContext  canvas + WebGL2
//   camera   kamera                                player     PlayerState (posisi, kecepatan, status)
//   move     MoveInput (diisi HUD, dibaca fisika)  look      TouchLook (geser layar = arah pandang)
//   touch    TouchAction mentah                    action     AirborneGate (tap/tahan; cincin sentuh)
//   world    World                                 screens    ScreenManager
//   time     WorldClock (jam dunia, fase bulan, warna langit)
//   weather  WeatherState (hujan: tingkat 0..1, siklus alami, /weather; lihat features/weather)
//   desktop  DesktopInput (keyboard + mouse di komputer)
//   debug    DebugState (layar F3 nyala/mati)
//   death    DeathState (kill(kunci), respawn(); lihat features/death)
//   titlebar TitleBar (pesan info singkat di atas hotbar: ctx.titlebar.show(teks); lihat features/titlebar)
//   sleep    SleepState (tidur di bed, titik respawn bed, lewati malam; lihat features/bed)
//   vitals   Vitals (darah, lapar, saturation, XP; aktif di mode Survival, lihat features/survival)
//   inventory  Inventory (hotbar 9 slot)           chat       ChatLog (riwayat chat; tampilan di screens/chat)
//   gpu      kelas GPU (classifyGpu)           stats  PerfStats (FPS, 1% low, waktu kerja nyata)
//   video    VideoSettings (FPS, awan, partikel, bayangan, radius cuaca, layar penuh, kecerahan, Reduce FPS; layar Video Settings; lihat features/video)
//   profile  SkinProfile (nama, tipe lengan, skin, jubah; diubah dari screen Skin, disimpan di localStorage)
//   keybinds KeyBinds (aksi -> tombol keyboard/mouse; diatur di layar Keyboard & Mouse, lihat features/keybinds)
//   hudVis   HudVisibility (F1: sembunyikan HUD; dibaca screens/hud/hud-screen.js)
//   cinematic CinematicCamera (F8 / tombol sentuh: penghalus kamera + black bar film; lihat features/cinematic)
//   freecam  FreeCam (tombol Cam / F9: kamera bebas, tahan lama = kunci posisi; lihat features/freecam)
//   freelock FreeLock (tombol Free Lock / F4: kamera mengorbit karakter, kepala tetap; lihat features/freelock)
//   zoom     Zoom (tahan C di komputer; tombol C + cubit di Android; animasi masuk/keluar; lihat features/zoom)
//   shot     Screenshot (F2: request() lalu app memanggil grab() setelah world.render; lihat features/capture)
//   cargo    CargoHost (mod .hm; dipasang app setelah dunia dan screen siap, lihat src/cargo)
export function createContext(options) {
  const glContext = new WebGLContext();
  if (!Options.hasSavedVideo()) { applyGpuDefaults(options, glContext.gpu); Options.persist(options); }   // sesi pertama: default ringan untuk GPU lemah (ikut ditulis ke options.json)
  const camera = new Camera(options.fov || FOV_DEG);
  camera.setSensitivityScale(options.cameraSensitivity);
  camera.setSmoothing(options.cameraSmoothing);
  const profile = new SkinProfile(options); // membaca nama tersimpan ke options.playerName, jadi dibuat sebelum ChatLog
  const player = new PlayerState();
  const touch = new TouchAction(glContext.canvas);
  const ctx = {
    options,
    glContext,
    gpu: glContext.gpu,
    stats: new PerfStats(),
    camera,
    player,
    move: new MoveInput(),
    look: new TouchLook(glContext.canvas),
    touch,
    action: new AirborneGate(touch, player),
    inventory: new Inventory(),
    chat: new ChatLog(options.chat, options.playerName),
    profile,
    time: new WorldClock(),
    weather: new WeatherState(),
    debug: new DebugState(),
    death: null,
    vitals: null,
    titlebar: new TitleBar(),
    sleep: null,
    world: null,
    screens: null,
    desktop: null,
    cargo: null,
    video: null,
    keybinds: new KeyBinds(),
    hudVis: new HudVisibility(),
    cinematic: null,
    freecam: null,
    freelock: null,
    twist: null,
    zoom: null,
    shot: null
  };
  profile.onChange(p => { ctx.chat.name = p.name; }); // chat memakai nama terbaru
  ctx.inventory.offhandEnabled = options.controls.offhandSlot !== false;   // Controls > Offhand Slot
  ctx.cinematic = new CinematicCamera(ctx);
  ctx.freecam = new FreeCam(ctx);
  ctx.freelock = new FreeLock(ctx);
  ctx.twist = new RollTwist(glContext.canvas, ctx);   // putar dua jari = kemiringan kamera (Free Cam / Free Lock, 360 Rotation ON)
  ctx.shot = new Screenshot(ctx);
  ctx.zoom = new Zoom(ctx); // memasang pendengar cubit di canvas, jadi dibuat setelah look + touch
  ctx.video = new VideoSettings(ctx);
  ctx.death = new DeathState(ctx);
  ctx.vitals = new Vitals(ctx);
  ctx.sleep = new SleepState(ctx);
  ctx.desktop = new DesktopInput(glContext.canvas, ctx); // keyboard + mouse; tidak berpengaruh di layar sentuh
  return ctx;
}

export function disposeContext(ctx) {
  ctx.sleep.dispose();
  ctx.zoom.dispose();
  ctx.twist.dispose();
  ctx.freelock.dispose();  // sebelum kamera dibuang: mengembalikan mode kamera
  ctx.freecam.dispose();   // sebelum kamera dibuang: mengembalikan mode kamera
  ctx.cinematic.dispose();
  ctx.shot.dispose();
  ctx.video.dispose();
  ctx.profile.dispose();
  ctx.desktop.dispose();
  ctx.look.dispose();
  ctx.touch.dispose();
  ctx.glContext.dispose();
}
