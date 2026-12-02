import { UiScreen, text, heading, space } from "../../ui/ui-kit.js";
import { FPS_CAP } from "../../app/game-loop.js";
import { GOV } from "../../core/platform/perf-governor.js";
import { tierDprCap, tierMinScale } from "../../core/platform/gpu-profile.js";
import { WorldConfig as W } from "../../features/blocks/config.js";
import { LiveLabel } from "./live-label.js";

const REFRESH_MS = 500;
const pct = v => Math.round(v * 100) + "%";
const onOff = v => (v ? "ON" : "OFF");
// Nama renderer dipendekkan supaya satu baris: "ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)" -> "ARM, Mali-G52 MC2"
const shortGpu = r => String(r || "?").replace(/^ANGLE \(/, "").replace(/, OpenGL ES [\d.]+\)?$/, "").replace(/\)$/, "").slice(0, 42);

// Layar "Performance Info" (dari Video Settings > GPU & Graphics). Bagian atas = angka NYATA yang diukur game saat ini
// (PerfStats, ukuran kanvas, status loop, kelas GPU). Bagian bawah = penjelasan cara kerja yang dibangun dari konstanta kode
// yang sama (FPS_CAP, GOV, gpu-profile), jadi angkanya tidak bisa menyimpang dari perilaku sebenarnya.
// Dunia berhenti selama layar ini terbuka, jadi FPS yang terbaca = biaya menggambar adegan diam, bukan saat bergerak.
export class PerformanceScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Performance Info", footer: "bottom" });
    this.t = REFRESH_MS;
    const live = (tip, color = "white") => new LiveLabel({ text: "...", align: "left", color, tip });
    this.rows = {
      fps: live(),
      low: live("The slowest 1% of frames in the last 5 seconds, shown as fps. A low number here means stutter even when FPS looks fine."),
      worst: live(),
      work: live("JavaScript time on the main thread per frame (update + GL commands). GL commands run on the GPU later and are not counted. High frame time with low work means the GPU or screen is the limit."),
      limit: live("The FPS limit that applies right now. VSync and Force FPS come from Video Settings."),
      dens: live(),
      size: live("Final size of the 3D canvas in pixels: screen size x density x Dynamic Resolution x Render Resolution."),
      dyn: live("Dynamic Resolution state. The step moves down when frames run slow and back up when there is room."),
      gpu: live(),
      cls: live("GPU class chosen from the GPU name, plus the Graphics Preset you picked. See How the GPU class works below."),
      world: live()
    };
    const R = this.rows, T = (s, o) => text(s, Object.assign({ align: "left" }, o));
    const hz = (name, p) => `**${name}** ${p}`;

    this.setBody([
      heading("Live numbers (measured now)"),
      T("The game is paused while this screen is open, so these numbers show the cost of drawing a still scene.", { color: "gray" }),
      R.fps, R.low, R.worst, R.work, R.limit, R.dens, R.size, R.dyn, R.gpu, R.cls, R.world,

      heading("How the FPS limit works"),
      T(hz("Normal:", `the game never draws more than ${FPS_CAP.normal} fps, even when Max Framerate is Unlimited (unless Lock FPS is on). Extra frames are never shown on a phone screen and only cost battery and heat.`)),
      T(hz("VSync ON:", "one frame per screen refresh, timed by the browser (requestAnimationFrame).")),
      T(hz("VSync OFF:", "the next frame is scheduled right away and held at the limit. The screen still shows one frame per refresh.")),
      T(hz("Force FPS:", `the only way past the normal limit. It holds the game between ${FPS_CAP.forceMin} and ${FPS_CAP.forceMax} fps (Unlimited = ${FPS_CAP.forceMax}, a Max Framerate under ${FPS_CAP.forceMin} is raised to ${FPS_CAP.forceMin}). Without Lock FPS the game never runs at thousands of fps.`)),
      T(hz("Lock FPS:", `your own choice, ${FPS_CAP.lockMin} to ${FPS_CAP.lockMax} fps in steps of ${FPS_CAP.lockStep}. It replaces Max Framerate, Force FPS and VSync. It is a limit, not a promise: the real FPS is lower when the CPU cannot keep up. Very high values keep the CPU at 100%, heat the phone, drain the battery and can lag the whole device.`)),
      T(hz("Reduce FPS When:", "adds a second limit: 10 fps when the page is hidden, and in AFK mode 30 fps after 1 minute and 10 fps after 10 minutes without input. The lower limit wins.")),

      heading("How Dynamic Resolution works"),
      T(`Every ${GOV.WINDOW} frames the game averages the frame time and compares it with the target (60 fps, or the screen refresh if that is stricter).`),
      T(`Over ${pct(GOV.SLOW)} of the target two checks in a row: the 3D size drops one step. Steps: ${GOV.STEPS.map(pct).join(", ")}.`),
      T(`Under ${pct(GOV.FAST)} of the target for ${GOV.UP_AFTER} checks in a row: it goes back up one step.`),
      T(`If a drop does not make frames at least ${Math.round(GOV.VERIFY_GAIN * 100)}% faster, the CPU is the limit, not the GPU. The game undoes the drop and stays still for ${GOV.LOCK_FIRST_MS / 1000} s (longer each time).`),

      heading("How the GPU class works"),
      T(`The browser gives the GPU name. Mali-G52 and below, Adreno 613 and below, and older Mali and PowerVR are Low. Software renderers (SwiftShader) get the lowest settings. Class sets the pixel density cap (Low ${tierDprCap("low")}x, Mid and High ${tierDprCap("mid")}x) and the lowest Dynamic Resolution (Low ${pct(tierMinScale("low"))}, others ${pct(tierMinScale("mid"))}).`),
      T("On the first launch, a Low GPU also starts with a shorter view distance, fewer particles and no entity shadows. After you change any Video Setting, your choices are kept and this is not applied again."),
      T("A name that shows a translation layer (LTW, gl4es, Zink, VirGL) is treated as Low and gets a slightly lower density cap, because it adds work to every draw call. Chrome usually hides that layer, so the real GPU decides.", { color: "gray" }),

      heading("What the numbers cannot tell"),
      T("Browsers do not expose GPU time. The game can only measure frame time and main thread work. If frame time is high while main thread work stays low, the GPU or the screen is the limit; if work is close to frame time, the CPU is.", { color: "gray" }),
      space(6)
    ]);
    this.setFooter([
      { label: "Done", onClick: () => ctx.screens.replace("video") },
      { label: "Reset Stats", onClick: () => { ctx.stats.reset(); this.t = REFRESH_MS; } }
    ]);
    this.update(0);
  }

  update(dtMs) {
    this.t += dtMs;
    if (this.t < REFRESH_MS || !this.rows) return;
    this.t = 0;
    const c = this.ctx, R = this.rows, v = c.video, s = c.stats.summary(1000), l = c.stats.summary(5000);
    const gl = c.glContext, cv = gl.canvas, perf = v.perf, dev = window.devicePixelRatio || 1;
    const none = !s.count;
    R.fps.set(none ? "FPS: -" : `FPS: ${Math.round(s.fps)}  (frame ${s.avgMs.toFixed(1)} ms)`);
    R.low.set(none ? "1% low: -" : `1% low: ${Math.round(l.lowFps)} fps  (last 5 s)`);
    R.worst.set(`Worst frame: ${c.stats.worst.toFixed(1)} ms`);
    R.work.set(none ? "Main thread work: -" : `Main thread work: ${s.workMs.toFixed(1)} ms per frame`);
    R.limit.set(`Limit: ${v.fpsLimit} fps  VSync ${onOff(v.vsyncActive)}  ` + (v.lockFps ? "Lock ON" : `Force ${onOff(v.forceFps)}`));
    R.dens.set(`Pixel density: device ${dev.toFixed(2)}x, cap ${+v.densityCap.toFixed(2)}x`);
    R.size.set(`3D size: ${cv.width}x${cv.height} px`);
    R.dyn.set(perf && perf.on ? `Dynamic Resolution: ON, ${pct(perf.scale)} (step ${perf.step + 1} of ${perf.maxStep + 1})` : "Dynamic Resolution: OFF");
    R.gpu.set(`GPU: ${shortGpu(c.gpu.renderer)}`);
    R.cls.set(`Class: ${v.gpuTier}${c.gpu.translated ? " (translation layer)" : ""}, preset ${v.gpuPreset}`);
    const L = c.world && c.world.get ? c.world.get("blocks") : null;
    R.world.set(`Chunks: ${L && L.chunks ? L.chunks.loaded : 0} loaded, distance ${W.renderDistance}`);
  }

  dispose() {
    this.rows = null;
    super.dispose();
  }
}
