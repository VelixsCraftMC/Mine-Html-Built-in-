import { WeatherConfig as C } from "./config.js";

const sample = ([lo, hi]) => lo + Math.floor(Math.random() * (hi - lo + 1));

// Keadaan cuaca dunia (global, satu untuk seluruh dunia seperti Minecraft). Hanya hujan biasa; petir menyusul.
//   raining  tujuan (true = sedang/akan hujan)       rain  0..1 tingkat hujan yang menyusul tujuan pelan-pelan (rainLevel Java)
//   timer    sisa tick sebelum cuaca berganti sendiri   cycle  false = cuaca beku (gamerule doWeatherCycle false)
// update() dipanggil layer "weather" sebelum jam dunia, lalu tingkat hujan dipakai langit, awan, kabut, cahaya, dan renderer hujan.
export class WeatherState {
  constructor() {
    this.raining = false;
    this.rain = 0;
    this.cycle = true;
    this.timer = sample(C.clearTicks);   // dunia baru: cerah dulu
  }

  get active() { return this.rain > 0; }

  update(dtMs) {
    const ticks = dtMs / C.tickMs;
    if (this.cycle) {
      this.timer -= ticks;
      if (this.timer <= 0) {
        this.raining = !this.raining;
        this.timer = sample(this.raining ? C.rainTicks : C.clearTicks);
      }
    }
    const step = C.fadePerTick * ticks;
    if (this.raining) this.rain = Math.min(1, this.rain + step);
    else this.rain = Math.max(0, this.rain - step);
  }

  // /weather clear [duration]: cerah sekarang; duration kosong = lama acak seperti Java
  setClear(ticks = null) {
    this.raining = false;
    this.timer = ticks === null ? sample(C.clearTicks) : ticks;
  }

  // /weather rain [duration]
  setRain(ticks = null) {
    this.raining = true;
    this.timer = ticks === null ? sample(C.rainTicks) : ticks;
  }
}
