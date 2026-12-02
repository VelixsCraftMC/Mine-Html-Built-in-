// Semua angka mode Survival ala Minecraft Java (satuan: tick, 1 tick = 50 ms). Ubah di sini, bukan di logika.
// Acuan: minecraft.wiki -> Health, Hunger, Experience, Breaking, Damage (Fall damage).
export const SurvivalConfig = Object.freeze({
  tickMs: 50,
  maxHealth: 20,            // 10 hati (1 hati = 2 HP)
  maxFood: 20,              // 10 paha ayam (1 ikon = 2 poin lapar)
  startSaturation: 0,       // saturation awal pemain baru (Java: 5). 0 = lapar langsung terlihat turun saat jalan/lompat; naikkan bila ingin penyangga
  difficulty: "hard",       // peaceful | easy | normal | hard: menentukan batas darah saat kelaparan (hard: lapar kosong + darah habis = mati; normal berhenti di 1 HP, easy di 10 HP)
  inventoryEnabled: false,  // Survival Inventory (tas + crafting) belum ada: tombol/tombol E tidak membukanya
  reach: 4.5,               // jangkauan Survival (Creative = WorldConfig.reach)
  fallDamage: true,
  safeFall: 3,              // jatuh <= 3 blok tidak melukai; lebih = ceil(jarak - 3) HP
  sprintMinFood: 6,         // lapar <= 6 (3 paha) tidak bisa lari
  regen: {
    fastTicks: 10,          // lapar penuh (20) + saturation > 0: sembuh tiap 10 tick sebesar min(saturation, 6) / 6
    slowTicks: 80,          // lapar >= 18: sembuh 1 HP tiap 80 tick (4 detik)
    slowFood: 18,
    slowExhaust: 6,         // tiap kesembuhan lambat menambah exhaustion 6
    starveTicks: 80         // lapar 0: luka 1 HP tiap 80 tick
  },
  exhaustion: {
    threshold: 4,           // exhaustion > 4: kurangi saturation 1 (habis = lapar 1)
    cap: 40,
    jump: 0.2,              // tiap lompat (lompat terus di tempat tetap menguras lapar)
    sprintJump: 0.4,        // lompat saat lari
    headBump: 0.3,          // kepala menumbuk blok saat lompat (lompat di bawah blok = jauh lebih boros)
    walkPerMeter: 0.04,     // jalan/jongkok per meter horizontal
    sprintPerMeter: 0.1,    // lari per meter horizontal (tanah dan udara, agar lari + lompat tetap menguras lapar)
    breakBlock: 0.005
  },
  hurt: { ticks: 10, tiltDegrees: 14 },   // terkena damage (Java hurtDuration 10 tick): kamera bergoyang miring maks 14 derajat + badan/tangan memerah selama itu
  blink: { hurtTicks: 20, healTicks: 10, holdTicks: 20 },   // kedip kontainer hati saat darah berubah
  breaking: {
    speed: 1,               // tangan kosong
    harvestDiv: 30,         // blok yang boleh dipanen: delta per tick = speed / hardness / 30
    noHarvestDiv: 100,      // butuh alat (properties.requires_tool) tapi tanpa alat
    airborneDiv: 5,         // di udara kecepatan / 5
    delayTicks: 5,          // jeda setelah blok pecah sebelum blok berikutnya mulai
    stages: 10              // destroy_stage_0..9
  }
});
