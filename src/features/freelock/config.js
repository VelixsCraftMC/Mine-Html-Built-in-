import { LOOK_DIST_MIN, LOOK_DIST_MAX, LOOK_DIST_DEF } from "../camera/camera.js";

// Angka Free Lock. Jarak orbit diatur di Controls > Free Lock... > Camera Distance; sensitivitas putar = Camera Sensitivity biasa (tidak ada pengaturan sendiri).
export const FreeLockConfig = Object.freeze({
  minDist: LOOK_DIST_MIN,   // jarak kamera ke mata karakter (blok)
  maxDist: LOOK_DIST_MAX,
  defDist: LOOK_DIST_DEF
});
