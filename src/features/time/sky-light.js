import { TimeConfig as C } from "./config.js";
import { WeatherConfig as WC } from "../weather/config.js";

// Rumus murni langit yang dipakai WorldClock (dipisah agar mudah dicek dan WorldClock tetap ramping).

// Kecerahan 0..1 untuk level cahaya langit 0..15 (boleh pecahan): kurva Minecraft v / (4 - 3v), lalu dicampur gamma
// ("Brightness" Moody = 0,5). Wiki Light: siang 15, hujan siang 12, tengah malam 4 -> malam sekitar 0,19, hujan siang sekitar 0,68.
export function skyBrightness(level) {
  const v = level / 15, b = v / (4 - 3 * v), inv = 1 - b, g = 1 - inv * inv * inv * inv;
  return b + (g - b) * C.gamma;
}

// Level cahaya langit dari daylight 0..1 (1 - getSkyDarken): gelap malam maksimum 11 -> level 4 (Wiki Daylight cycle)
export function skyLevel(daylight) {
  return 15 - C.skyDarkMax * (1 - daylight);
}

// Warna awan (ClientLevel.getCloudColor): putih x (0,1 + 0,9 f) untuk merah/hijau, biru x (0,15 + 0,85 f);
// hujan mencampur ke abu-abu (luminans x 0,6) sebesar 95% x hujan. f = kecerahan langit 0..1. Hasil ke out[0..2].
export function cloudColor(out, f, rain) {
  let r = f * 0.9 + 0.1, b = f * 0.85 + 0.15;
  if (rain > 0) {
    const k = rain * WC.cloudMix, gray = (r * 0.89 + b * 0.11) * WC.cloudGray;
    r = r * (1 - k) + gray * k;
    b = b * (1 - k) + gray * k;
  }
  out[0] = out[1] = r;
  out[2] = b;
  return out;
}
