// Konstanta bed ala Minecraft Java (https://minecraft.wiki/w/Bed). Arah 0..3 = utara (-z), timur (+x), selatan (+z), barat (-x),
// searah jarum jam (sama dengan chest). facing = arah dari bagian foot menuju bagian head (BedBlock.FACING).
export { DX, DZ, cw, ccw, rotX, rotZ, dirIndex } from "../chest/chest-config.js";

export const FOOT = 0, HEAD = 1;       // BedPart
export const BED_HEIGHT = 9 / 16;      // puncak bed: 9 piksel
export const BED_BASE_Y = 3 / 16;      // dasar kasur: 3 piksel (BedBlock.BASE = box(0, 3, 0, 16, 9, 16)); di bawahnya hanya kaki
export const BED_LEG = 3 / 16;         // kaki bed 3 x 3 x 3 piksel di dua sudut ujung luar tiap bagian (LEG_WIDTH = 3)

export const SleepConfig = Object.freeze({
  tickMs: 50,
  sleepTicks: 100,        // tidur "cukup lama" setelah 100 tick (5 detik): malam dilewati
  fadeOutTicks: 10,       // layar gelap memudar 10 tick setelah bangun (Gui.renderSleepOverlay)
  overlayRgb: [16, 16, 32],
  overlayMaxAlpha: 220 / 255,
  bodyShift: 0.4,         // posisi tubuh bergeser ke arah headboard (LivingEntity.setPosToBed)
  bodyY: 11 / 16,         // tinggi titik tubuh di atas dasar bed (kasur 9/16 + setengah tebal badan)
  eye: 0.5,               // tinggi kamera saat tidur: mata 0,2 + geser kamera 0,3 (Camera.setup)
  rangeXZ: 3,             // bedInRange: |dx| <= 3, |dy| <= 2, |dz| <= 3
  rangeY: 2,
  bodyLength: 1.62,       // jarak kaki ke kepala saat berbaring (tinggi mata berdiri)
  messageMs: 3000
});

export const BedText = Object.freeze({
  notNow: "You can sleep only at night or during thunderstorms",
  tooFar: "You may not rest now; the bed is too far away",
  obstructed: "This bed is obstructed",
  spawnSet: "Respawn point set",
  homeMissing: "Your home bed was missing or obstructed",
  leave: "Leave Bed"
});
