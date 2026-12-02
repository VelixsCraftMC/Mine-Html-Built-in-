// Semua angka gerakan ada di sini agar mudah diubah/dimodifikasi tanpa menyentuh logika.
export const MoveConfig = Object.freeze({
  walkSpeed: 4.317,      // blok/detik (jalan Minecraft)
  sneakSpeed: 1.295,     // 30% dari jalan
  sprintMul: 1.3,        // lari = 5,6 blok/detik
  flySprintMul: 2.0,
  flySpeed: 10.89,       // terbang kreatif
  flyUpSpeed: 7.5,       // naik saat tombol lompat ditahan
  flyDownSpeed: 7.5,     // turun saat jongkok aktif
  // Sisa selisih kecepatan setelah 1 detik (makin kecil = makin cepat menyusul target). Nilai Minecraft:
  groundDamp: 0.0000055, // gesekan tanah 0,6 x 0,91 = 0,546 per tick -> start/berhenti terasa berinersia
  flyDamp: 0.152,        // terbang horizontal: 0,91 per tick
  flyVertDamp: 0.0000366, // terbang vertikal: 0,6 per tick
  airDamp: 0.152,        // di udara: 0,91 per tick (momentum lompat terjaga)
  jumpDelayMs: 500,      // jeda antar lompat (Java: 10 tick); mencegah lompat tiap frame saat kepala terhalang blok
  jumpSpeed: 9.0,        // tinggi lompat sekitar 1,26 blok
  sprintJumpBoost: 4.0,  // lompat saat lari menambah dorongan ke depan 0,2 blok/tick = 4 blok/detik (Java); 0 = mati
  gravity: 32.0,
  terminalSpeed: 78.4,
  eyeHeight: 1.62,
  sneakEyeDrop: 0.35,    // mata turun menjadi 1,27 saat jongkok
  // Spectator (Java): terbang tanpa gravitasi dan tembus blok, sedikit lebih cepat dari terbang kreatif (x1,3)
  spectatorFlySpeed: 14.2,
  spectatorSprintMul: 2.0,
  spectatorUpSpeed: 10,
  spectatorDownSpeed: 10,
  spectatorHeadAlpha: 0.4, // kepala setengah transparan; badan, lengan, kaki, jubah tidak digambar
  attackCooldownMs: 250, // pulih serangan tangan kosong (Minecraft: kecepatan serang 4/detik = 5 tick); mengisi bilah Attack Indicator
  doubleTapMs: 300,      // dua kali tap lompat = terbang/berhenti terbang
  mineInAir: true,       // creative: tahan menghancurkan juga berfungsi saat terbang/di udara
  // Bed (BedBlock Java): mendarat di bed memantulkan pemain dan melunakkan luka jatuh. Jongkok = tanpa pantulan dan luka penuh (isSuppressingBounce)
  bedBounce: 0.66,       // kecepatan pantul = 66% kecepatan benturan (bounceUp: -vy x 0,66; mob/item 0,8)
  bedFallMul: 0.5,       // luka jatuh di bed x 0,5 (fallOn: causeFallDamage(jarak, 0.5))
  bedBounceMin: 3        // blok/detik: benturan di bawah ini (berdiri, turun langkah kecil) tidak memantul agar tidak bergetar
});
