import { TimeConfig as C } from "./config.js";
import { SkyConfig } from "../sky/config.js";
import { WeatherConfig as WC } from "../weather/config.js";
import { skyBrightness, skyLevel, cloudColor } from "./sky-light.js";

const TAU = Math.PI * 2;
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const frac = x => x - Math.floor(x);

// Sudut langit Minecraft (Level.getTimeOfDay): 0 = matahari di zenith, 0,25 = tenggelam di barat, 0,5 = tengah malam,
// 0,75 = terbit di timur. Gerakannya tidak linear terhadap tick (sedikit lebih lambat di dekat cakrawala).
export function celestialAngle(timeOfDay) {
  const f = frac(timeOfDay / C.dayTicks - 0.25);
  const g = 0.5 - Math.cos(f * Math.PI) / 2;
  return f + (g - f) / 3;
}

// Jam dunia + keadaan langit turunan, semua memakai rumus Java Edition. Dibaca layer (matahari, bulan, bintang, awan,
// blok) lewat ctx.time. Elevasi 0 = timur, 90 = zenith, 180 = barat (sama dengan SunRenderer).
//   sky / fog      warna langit dan kabut = warna biome x kecerahan langit (getSkyColor, getBrightnessDependentFogColor)
//   daylight       0..1 = 1 - pengurangan cahaya langit (getSkyDarken); dasar cahaya blok
//   starBrightness 0..0,5 kecerahan bintang (getStarBrightness; maksimum 0,5 seperti Minecraft)
//   cloud / cloudBrightness  warna awan rgb dan komponen merahnya (getCloudColor, biru sedikit lebih terang saat senja)
//   rain           0..1 tingkat hujan (diisi layer weather lewat setRain): langit/kabut/awan menjadi abu-abu, cahaya langit berkurang, matahari/bulan/bintang memudar
//   glow / glowSide  warna dan sisi cahaya fajar/senja (getSunriseColor): [r, g, b, alpha]; alpha 0 = tidak ada; sisi +1 timur, -1 barat
export class WorldClock {
  constructor() {
    this.total = C.startTime;   // total tick sejak dunia dibuat
    this.running = C.cycle;
    this.sky = Float32Array.from(SkyConfig.sky);
    this.fog = Float32Array.from(SkyConfig.fog);
    this.fogView = new Float32Array(3); // kabut setelah dicampur cahaya fajar/senja sesuai arah pandang
    this.glow = new Float32Array(4);
    this.cloud = new Float32Array(3);   // warna awan rgb (getCloudColor)
    this.glowSide = 1;
    this.brightness = 1;
    this.skyView = new Float32Array(3);  // langit setelah digelapkan void
    this.voidColor = new Float32Array(3); // warna cakram gelap di bawah cakrawala
    this.eyeY = SkyConfig.voidFadeY + 1;
    this.voidScale = 1;  // 1 = normal, 0 = hitam penuh (kedalaman void)
    this.voidDim = 1;    // pengali gelap langit/kabut/awan = void x cakram (1 = normal)
    this.rain = 0;       // tingkat hujan 0..1 (setRain)
    this.rainDirty = false;
    this.voidDisc = 0;   // 0..1 seberapa gelap bagian bawah cakrawala (mata di bawah permukaan dunia)
    this.refresh();
  }

  // Tinggi mata pemain (dunia). Dipanggil app tiap frame, juga saat jeda dan layar kematian.
  setEyeY(y) {
    this.eyeY = y;
    const S = SkyConfig;
    const d = clamp01((y - S.voidBlackY) / (S.voidFadeY - S.voidBlackY));
    this.voidScale = d * d;
    this.voidDisc = clamp01((S.voidHorizonY - y) / S.voidHorizonBlend);
    this.voidDim = this.voidScale * (1 - (1 - S.voidDim) * this.voidDisc);
  }

  // Langit di atas, sudah digelapkan void
  skyColor() {
    const o = this.skyView, k = this.voidDim;
    for (let i = 0; i < 3; i++) o[i] = this.sky[i] * k;
    return o;
  }

  // Warna cakram di bawah cakrawala: gelap gulita (SkyConfig.voidDiscColor), bukan biru seperti Java
  voidDiscColor() {
    const o = this.voidColor, d = SkyConfig.voidDiscColor, k = this.voidScale;
    o[0] = d[0] * k; o[1] = d[1] * k; o[2] = d[2] * k;
    return o;
  }

  get timeOfDay() { return ((this.total % C.dayTicks) + C.dayTicks) % C.dayTicks; }
  get day() { return Math.floor(this.total / C.dayTicks); }
  get moonPhase() { return ((this.day % 8) + 8) % 8; }
  get moonName() { return C.moonPhases[this.moonPhase]; }

  // Ganti jam dalam hari ini (hari tetap)
  set(ticks) {
    this.total = this.day * C.dayTicks + (((Math.floor(ticks) % C.dayTicks) + C.dayTicks) % C.dayTicks);
    this.refresh();
  }

  add(ticks) {
    this.total += Math.floor(ticks);
    this.refresh();
  }

  // Tingkat hujan dari WeatherState. Hanya menghitung ulang warna bila nilainya berubah (waktu berhenti pun tetap ikut berubah)
  setRain(r) {
    if (r === this.rain) return;
    this.rain = r;
    this.rainDirty = true;
  }

  update(dtMs) {
    if (this.running) this.total += dtMs * 0.001 * C.tickRate;
    if (this.running || this.rainDirty) this.refresh();
  }

  refresh() {
    const a = this.celestial = celestialAngle(this.timeOfDay);
    this.sunElevation = (((90 + a * 360) % 360) + 360) % 360;
    this.moonElevation = (this.sunElevation + 180) % 360;
    const cs = Math.cos(a * TAU);
    const f = this.sunlight = clamp01(cs * 2 + 0.5);                   // kecerahan langit/kabut/awan
    const rain = this.rain, dry = 1 - rain;
    this.rainDirty = false;
    this.daylight = clamp01(cs * 2 + 0.2) * (1 - rain * WC.skyLightLoss); // 1 - getSkyDarken (hujan: x (1 - 5/16 x hujan))
    const s = clamp01(1 - (cs * 2 + 0.25));
    this.starBrightness = s * s * 0.5 * dry;                             // getStarBrightness: maksimum 0,5; bintang tertutup awan hujan
    this.cloudBrightness = cloudColor(this.cloud, f, rain)[0];           // awan hujan abu-abu (getCloudColor); warna penuh di this.cloud
    const fm = f * 0.94 + 0.06, fb = f * 0.91 + 0.09;   // pengali kabut per kanal (tanpa array sementara: refresh jalan tiap frame)
    const fogRG = 1 - rain * WC.fogDarkRG, fogB = 1 - rain * WC.fogDarkB;
    for (let i = 0; i < 3; i++) {
      this.sky[i] = SkyConfig.sky[i] * f;
      this.fog[i] = SkyConfig.fog[i] * (i === 2 ? fb * fogB : fm * fogRG);
    }
    if (rain > 0) { // langit hujan: campur ke abu-abu (luminans x 0,6) sebesar 75% x hujan (ClientLevel.getSkyColor)
      const sk = this.sky, gray = (sk[0] * 0.3 + sk[1] * 0.59 + sk[2] * 0.11) * WC.skyGray, k = 1 - rain * WC.skyMix;
      for (let i = 0; i < 3; i++) sk[i] = sk[i] * k + gray * (1 - k);
    }
    this.brightness = skyBrightness(skyLevel(this.daylight));   // cahaya langit -> kecerahan (siang 1, hujan siang 0,68, malam 0,19)
    // Cahaya fajar/senja hanya saat matahari dekat cakrawala (cos sudut antara -0,4 dan 0,4)
    const g = this.glow;
    if (cs >= -0.4 && cs <= 0.4) {
      const k = cs / 0.4 * 0.5 + 0.5;
      const al = 1 - (1 - Math.sin(k * Math.PI)) * 0.99;
      g[0] = k * 0.3 + 0.7; g[1] = k * k * 0.7 + 0.2; g[2] = 0.2; g[3] = al * al;
    } else {
      g[3] = 0;
    }
    this.glowSide = Math.sin(a * TAU) < 0 ? 1 : -1;
  }

  // Warna kabut untuk arah pandang dengan komponen X = lookX (vektor satuan). Menghadap sisi matahari terbit/tenggelam:
  // kabut dicampur warna cahaya fajar/senja (FogRenderer). Dipakai langit dan blok agar cakrawala dan tepi dunia selaras.
  fogFor(lookX) {
    const out = this.fogView, g = this.glow, w = lookX * this.glowSide * g[3];
    // Di bawah dunia kabut menjadi abu-abu netral (SkyConfig.voidFog); makin dalam di void makin gelap (voidScale)
    const k = this.voidScale, d = this.voidDisc, vf = SkyConfig.voidFog;
    for (let i = 0; i < 3; i++) {
      const f = w > 0 ? this.fog[i] + (g[i] - this.fog[i]) * w : this.fog[i];
      out[i] = (f + (vf[i] - f) * d) * k;
    }
    return out;
  }

  // Jam "HH:MM" ala Minecraft (tick 0 = 06:00)
  clockText() {
    const m = Math.floor((this.timeOfDay / C.dayTicks) * 1440 + 360) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }
}
