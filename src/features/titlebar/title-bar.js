import { GameClock } from "../../core/clock/game-clock.js";

// Title bar (overlay message / actionbar Java): satu baris info singkat di atas hotbar, mis. "You can sleep only at night or during
// thunderstorms". Tampil penuh lalu memudar 1 detik terakhir (Gui.overlayMessageTime = 60 tick, alfa = sisa tick / 20).
// Hanya data + waktu; gambarnya ada di screens/hud/controls/title-bar.js. Pakai: ctx.titlebar.show("teks", "white").
// Memakai GameClock, jadi waktunya ikut membeku saat game dijeda.
const DEFAULT_MS = 3000;
const FADE_MS = 1000;

export class TitleBar {
  constructor() {
    this.text = "";
    this.color = "white";
    this.start = -1e9;
    this.ms = 0;
    this.version = 0;   // naik tiap show(): HUD menggambar ulang teksnya
  }

  show(text, color = "white", ms = DEFAULT_MS) {
    this.text = String(text);
    this.color = color;
    this.start = GameClock.now;
    this.ms = ms;
    this.version++;
  }

  clear() {
    this.ms = 0;
    this.version++;
  }

  // 0..1: penuh selama sisa waktu > FADE_MS, lalu memudar linear sampai hilang
  get alpha() {
    if (!this.text || this.ms <= 0) return 0;
    const left = this.ms - (GameClock.now - this.start);
    return left <= 0 ? 0 : Math.min(1, left / FADE_MS);
  }
}
