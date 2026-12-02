import { GameFS } from "../storage/game-fs.js";

const FILE = "options.json";
const DELAY = 500;
let timer = 0, latest = null;

async function flush() {
  clearTimeout(timer);
  timer = 0;
  const o = latest;
  latest = null;
  if (o) try { await GameFS.writeJson(FILE, o); } catch (err) { console.warn("[Options] options.json gagal ditulis:", err); }
}

// options.json di folder game (minecraft_html/options.json): sumber utama pengaturan. Ditulis ulang (ditunda 0,5 detik) tiap pengaturan berubah;
// pemain boleh mengeditnya langsung dari luar game. Nilai yang rusak diganti default saat dimuat (Options.sanitize).
export const OptionsStore = {
  read: () => GameFS.readJson(FILE, null),
  write(options) {
    latest = options;
    clearTimeout(timer);
    timer = setTimeout(flush, DELAY);
  },
  flush,
  // Pasang ke Options: semua simpanan (video, controls, FOV, skala GUI) ikut menulis options.json
  attach(Options) {
    Options.sink = o => this.write(o);
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => { flush(); });
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    }
  }
};
