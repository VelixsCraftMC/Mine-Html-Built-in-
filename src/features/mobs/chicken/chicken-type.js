import { MobTypes } from "../mob-types.js";

const DEG = Math.PI / 180;
const LEG_SWING = 80 * DEG;   // ayun kaki penuh saat jalan: animation.chicken.move = cos(...) * 80 derajat (assets/models/entity/chicken/chicken.animation.json)
const WALK_LIMB = 0.4;        // limbSpeed saat jalan normal (0,1 blok/tick x 4); di atas ini ayunan sudah penuh

// Ayam (Minecraft Java Edition, Minecraft Wiki "Chicken"):
//   kotak tabrak 0,4 x 0,7 (bayi 0,2 x 0,35), darah 4, jatuh pelan dan tanpa kerusakan jatuh, bayi dewasa dalam 20 menit (24000 tick).
//   Perilaku: berjalan acak (interval 120 tick, jarak <= 10 blok), berhenti sebentar, menoleh acak, melihat pemain dalam 6 blok.
//   Despawn: ayam tidak despawn alami (hanya ayam joki); ubah despawn: true untuk memakai aturan despawn umum (MobConfig.despawn).
//   Spawn egg di ayam dewasa memunculkan anak ayam (MobStore.useEgg).
//   Terluka: panik (lari 1,4 x jalan, PanicGoal Java). Mati: roboh 20 tick lalu asap (MobStore).
export const CHICKEN = {
  id: "chicken",
  name: "Chicken",
  egg: "spawn_egg_chicken",   // id item spawn egg
  width: 0.4, height: 0.7, eye: 0.644, shadow: 0.3,
  speed: 0.1,                 // blok per tick saat berjalan (~2 blok/detik)
  panicSpeed: 1.4,            // PanicGoal ayam: lari 1,4 x kecepatan jalan
  health: 4,
  growTicks: 24000,
  slowFall: 0.6,              // kecepatan jatuh x 0,6 di udara: jatuh pelan, sayap mengepak
  strollInterval: 120, strollRange: 10,   // RandomStrollGoal: peluang 1/120 per tick, tujuan <= 10 blok
  stayMin: 40, stayMax: 120,  // berdiri diam setelah sampai (tick)
  lookRange: 6,               // LookAtPlayerGoal
  despawn: false,
  baby: { width: 0.2, height: 0.35, eye: 0.322, speed: 0.08, scale: 1 },
  model: {
    geo: "assets/models/entity/chicken/chicken.geo.json",
    texture: "assets/textures/entity/chicken/chicken_temperate.png",
    babyTexture: "assets/textures/entity/chicken/chicken_temperate_baby.png",
    groups: { body: ["body"], head: ["head", "comb", "beak"], leg0: ["leg0"], leg1: ["leg1"], wing0: ["wing0"], wing1: ["wing1"] }
  },

  // Dipanggil tiap tick setelah fisika: animasi sayap (Chicken.aiStep)
  tick(m) {
    m.oFlap = m.flap; m.oDestPos = m.destPos;
    m.destPos = Math.max(0, Math.min(1, m.destPos + (m.onGround ? -1 : 4) * 0.3));
    if (!m.onGround && m.flapping < 1) m.flapping = 1;
    m.flapping *= 0.9;
    m.flap += m.flapping * 2;
  },

  // Rotasi tulang (rad [x, y, z]) dari nilai terinterpolasi v = { headYaw, headPitch, limbPos, limbSpeed, flap, destPos }.
  // Kaki: ayunan penuh (80 derajat) saat jalan, mengecil sendiri saat berhenti (limbSpeed meluruh).
  // Sayap: wing0 ada di sisi +X, wing1 di sisi -X. Putaran +z sebesar flap mengangkat wing0 keluar dan ke atas; wing1
  // (cermin) harus berputar sebesar -flap agar ikut terangkat keluar dan ke atas. Tanda yang sama akan menjatuhkannya masuk badan.
  pose(v, out) {
    const leg = Math.cos(v.limbPos * 0.6662) * LEG_SWING * Math.min(1, v.limbSpeed / WALK_LIMB);
    const flap = (Math.sin(v.flap) + 1) * v.destPos;
    out.head = [v.headPitch, v.headYaw, 0];
    out.leg0 = [leg, 0, 0];
    out.leg1 = [-leg, 0, 0];
    out.wing0 = [0, 0, flap];
    out.wing1 = [0, 0, -flap];
    return out;
  }
};

MobTypes.register(CHICKEN);
