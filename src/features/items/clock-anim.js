import { ItemAnim } from "./item-anim.js";

// Clock: frame = sudut langit Minecraft (0 = matahari di zenith / tengah hari, 0,5 = tengah malam) x jumlah frame.
// source.skyAngle() dari app (celestialAngle di features/time/world-clock.js); offset = frame saat tengah hari.
ItemAnim.register("clock", (a, s) => {
  const n = a.frames;
  return (((Math.round(s.skyAngle() * n) + (a.offset | 0)) % n) + n) % n;
});
