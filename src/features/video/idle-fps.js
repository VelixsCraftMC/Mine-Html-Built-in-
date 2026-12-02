// "Reduce FPS When" ala Minecraft Java: batas FPS TAMBAHAN yang hanya aktif saat pemain tidak sedang bermain.
//   minimised : 10 fps saat halaman tersembunyi (jendela diminimalkan / tab di belakang)
//   afk       : sama seperti minimised, ditambah 30 fps setelah 1 menit tanpa input dan 10 fps setelah 10 menit tanpa input
// Modul ini hanya MENGHITUNG batasnya (capMs, 0 = tidak ada batas) dan memanggil onChange(capMs) bila berubah;
// VideoSettings yang menerapkannya ke GameLoop. Input terakhir dicatat lewat satu penanda waktu (tanpa alokasi per kejadian).
export const REDUCE = Object.freeze(["minimised", "afk"]);

const HIDDEN_MS = 1000 / 10;   // 10 fps
const AFK_SOFT_AT = 60000, AFK_SOFT_MS = 1000 / 30;   // 1 menit tanpa input -> 30 fps
const AFK_HARD_AT = 600000;    // 10 menit tanpa input -> 10 fps
const POLL_MS = 1000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];

export class IdleFps {
  constructor(onChange) {
    this.onChange = onChange;
    this.mode = "afk";
    this.capMs = 0;
    this.last = performance.now();
    this.timer = 0;
    // input: catat waktu; bila sedang dibatasi, langsung cek ulang supaya FPS kembali normal tanpa menunggu poll berikutnya
    this.onInput = () => { this.last = performance.now(); if (this.capMs > 0) this.poll(); };
    this.onVisible = () => { this.last = performance.now(); this.poll(); };
  }

  start(mode) {
    this.stop();
    this.mode = REDUCE.includes(mode) ? mode : "afk";
    this.last = performance.now();
    for (const ev of EVENTS) window.addEventListener(ev, this.onInput, { passive: true, capture: true });
    document.addEventListener("visibilitychange", this.onVisible);
    this.timer = setInterval(() => this.poll(), POLL_MS);
    this.poll();
  }

  setMode(mode) {
    if (!REDUCE.includes(mode)) return;
    this.mode = mode;
    this.poll();
  }

  poll() {
    let ms = 0;
    if (document.hidden) ms = HIDDEN_MS;
    else if (this.mode === "afk") {
      const idle = performance.now() - this.last;
      ms = idle >= AFK_HARD_AT ? HIDDEN_MS : idle >= AFK_SOFT_AT ? AFK_SOFT_MS : 0;
    }
    if (ms === this.capMs) return;
    this.capMs = ms;
    this.onChange(ms);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    for (const ev of EVENTS) window.removeEventListener(ev, this.onInput, true);
    document.removeEventListener("visibilitychange", this.onVisible);
  }
}
