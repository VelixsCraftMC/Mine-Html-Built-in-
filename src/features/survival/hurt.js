import { SurvivalConfig as S } from "./config.js";

const DEG = Math.PI / 180;

// Kemiringan kamera saat terluka (GameRenderer.bobHurt Java): f = hurtTime / 10; roll = -sin(f^4 * PI) * 14 derajat, dalam radian.
// hurtTime = sisa tick efek terluka (pecahan, menurun dari S.hurt.ticks ke 0).
export function hurtRoll(hurtTime) {
  if (hurtTime <= 0) return 0;
  const f = Math.min(hurtTime / S.hurt.ticks, 1);
  return -Math.sin(f * f * f * f * Math.PI) * S.hurt.tiltDegrees * DEG;
}
