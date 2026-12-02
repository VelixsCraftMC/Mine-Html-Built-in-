import { DeathConfig as C } from "./config.js";

const DEG = Math.PI / 180;

// deathTime = tick sejak mati (pecahan, sudah termasuk partialTick).
// Sudut roboh badan, LivingEntityRenderer.setupRotations: sqrt((t - 1) / 20 * 1,6), maks 1, x 90 derajat.
export function flipDegrees(deathTime) {
  let f = (deathTime - 1) / C.deathTicks * 1.6;
  f = f > 0 ? Math.sqrt(f) : 0;
  return Math.min(f, 1) * C.flipDegrees;
}

// Kemiringan kamera (GameRenderer.bobHurt): 40 - 8000 / (min(t, 20) + 200) derajat, dalam radian
export function cameraRoll(deathTime) {
  const f = Math.min(deathTime, C.deathTicks);
  return (40 - 8000 / (f + 200)) * DEG;
}

// Setelah 20 tick badan dihapus (diganti asap)
export function isRemoved(deathTime) {
  return deathTime >= C.deathTicks;
}
