import { DeviceGuard } from "../core/platform/device-guard.js";
import { OrientationLock } from "../core/platform/orientation-lock.js";
import { Options } from "../core/options/options.js";
import { OptionsStore } from "../core/options/options-store.js";
import { ensureStorage } from "../screens/storage-gate/storage-gate.js";
import { ScreenManager } from "../core/screen/screen-manager.js";
import { ScreenRegistry } from "../core/screen/screen-registry.js";
import { World } from "../world/world.js";
import { LayerRegistry } from "../world/layer-registry.js";
import { createContext, disposeContext } from "./context.js";
import { GameLoop } from "./game-loop.js";
import { BlockTypes } from "../features/blocks/block-types.js";
import { GameClock } from "../core/clock/game-clock.js";
import { PerfGovernor } from "../core/platform/perf-governor.js";
import { prepareMods, loadMods } from "../cargo/index.js";
import { ZoomAnims } from "../features/zoom/zoom-anims.js";
import { ShaderPack } from "../shaders/shader-pack.js";
import { PostFx } from "../features/postfx/post-fx.js";
import { ItemAnim } from "../features/items/index.js";
import { DeathConfig } from "../features/death/config.js";
import { celestialAngle } from "../features/time/world-clock.js";

const START_SCREEN = "hud";

// Kerangka aplikasi: merakit konteks, dunia, dan screen, lalu menjalankan loop.
// Isi game tidak ada di sini: dunia = world/layers, tampilan = screens.
export class MineHTMLApp {
  constructor() {
    this.ctx = null;
    this.loop = null;
  }

  // Memuat font Minecraft; gagal = pakai font cadangan, game tetap jalan
  static async loadFont() {
    try {
      if (document.fonts && document.fonts.load) await document.fonts.load('16px "Mojangles"');
    } catch (err) {
      console.warn("[MineHTML] font Mojangles gagal dimuat:", err);
    }
  }

  async init() {
    if (!DeviceGuard.validate()) return;
    OrientationLock.init();
    await MineHTMLApp.loadFont(); // Mojangles harus siap sebelum canvas nametag dan hotbar menggambar teks
    try { await ensureStorage({ openFiles: () => import("../features/filemanager/file-manager.js").then(m => m.openFileManager()) }); } catch (err) { console.warn("[MineHTML] penyimpanan lokal tidak siap:", err); } // layar perizinan (pertama kali): membuat folder game minecraft_html/ (mods/, options.json, .cache/)
    OptionsStore.attach(Options);
    const options = await Options.load("option.json", OptionsStore); // options.json di folder game; selalu valid (default bila gagal)
    await prepareMods(); // mods/*.hm dibaca dan aset modnya dipasang ke jalur aset game, SEBELUM blok/tekstur dimuat

    await BlockTypes.load(); // assets/blockstate + tekstur blok (+ blok dari mod); dipakai dunia dan hotbar
    await ZoomAnims.load();  // assets/zoom/zoom_in.json + zoom_out.json (animasi zoom; gagal = bawaan)

    const ctx = this.ctx = createContext(options);
    // Compile paralel semua shader kecil sekaligus (jumlah = pemilik program); layer nanti mengambil yang sudah jadi
    try { ShaderPack.prewarm(ctx.glContext.getGL(), { player: 1, sky: 1, sun: 2, stars: 1, glow: 1, clouds: 1, nametag: 1, wire: 1, shadow: 1, particle: 2, crack: 1, rain: 1 }); }
    catch (err) { console.warn("[MineHTML] prewarm shader dilewati:", err); }
    ItemAnim.bind({ player: ctx.player, camera: ctx.camera, spawn: DeathConfig.spawn, skyAngle: () => celestialAngle(ctx.time.timeOfDay) });   // jarum compass: arah ke spawn dari posisi + yaw pemain
    ctx.postfx = new PostFx(ctx); // efek layar penuh (post shader); dunia digambar lewat ctx.postfx.render
    ctx.world = new World(ctx); // harus terpasang di ctx sebelum layer dibuat (layer memakai ctx.world)
    ctx.world.build(LayerRegistry);
    ctx.screens = new ScreenManager(ctx, ScreenRegistry);
    ctx.screens.open(START_SCREEN);
    ctx.chat.system(`${options.playerName} bergabung ke permainan`, "yellow");
    ctx.cargo = await loadMods(ctx); // kode mod (.hm) lewat CargoApi, setelah ctx/dunia/screen lengkap; mod rusak dilewati

    this.perf = new PerfGovernor(ctx.glContext, options);   // resolusi render dinamis: FPS tidak anjlok mendadak
    this.loop = new GameLoop((dt, raw) => this.tick(dt, raw), 100, options.maxFps);   // option.json: maxFps (0 = tanpa batas)
    ctx.video.attach(this.loop, this.perf);   // Video Settings: batas FPS bisa diubah saat berjalan
    ctx.video.applyAll();                     // terapkan pengaturan video tersimpan
    this.loop.start();
    ctx.screens.preload();   // modul screen malas dimuat pelan-pelan saat CPU senggang
  }

  tick(dtMs, rawMs) {
    const c = this.ctx, w0 = performance.now();
    this.perf.sample(dtMs);
    const paused = c.screens.pausesGame;
    GameClock.advance(paused ? 0 : dtMs); // animasi berbasis waktu ikut membeku saat jeda
    if (paused) c.look.consumeDelta(); // dunia berhenti: buang geseran agar tidak melompat
    else c.world.update(dtMs);
    c.screens.update(dtMs);
    c.cinematic.update(rawMs || dtMs);   // bar film meluncur walau game dijeda
    if (c.cargo) c.cargo.events.emit("tick", dtMs, paused); // mod: peristiwa "tick" tiap frame

    c.zoom.update(rawMs || dtMs);   // animasi zoom jalan juga saat jeda, jadi zoom out tidak menggantung
    c.camera.follow(c.player.pos, c.player.eye);
    c.time.setEyeY(c.player.pos[1] + c.player.eye); // void: langit/kabut menggelap menurut kedalaman (semua mode, juga saat mati)
    c.camera.update(c.glContext.getAspect(), c.player.bob);
    c.postfx.render(c.world, c.camera);   // = world.render bila tidak ada efek layar aktif
    c.shot.update();   // tombol F2 sentuh untuk screen modal (inventory, container, menu)
    c.shot.grab();     // F2: salin kanvas segera setelah render, sebelum buffer WebGL dibuang
    c.stats.sample(rawMs || dtMs, performance.now() - w0);   // PerfStats: selang frame nyata + kerja thread utama
  }

  destroy() {
    if (this.loop) this.loop.stop();
    const c = this.ctx;
    if (!c) return;
    if (c.cargo) c.cargo.dispose(); // lepas semua mod: pendaftaran dibatalkan sebelum screen/dunia dibuang
    c.screens.dispose();
    c.postfx.dispose();
    c.world.dispose();
    disposeContext(c);
    this.ctx = null;
  }
}
