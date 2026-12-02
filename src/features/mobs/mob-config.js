// Aturan umum mob (bukan satu jenis): tick, batas jumlah, jarak simulasi, despawn (Minecraft Wiki), serangan, dan mati.
export const MobConfig = {
  tickMs: 50,            // satu tick = 50 ms (20 tick/detik), sama dengan WorldConfig.tickMs
  maxMobs: 64,           // jumlah mob maksimum di dunia; yang tertua dihapus (seperti maxDrops pada item jatuh)
  maxFrameMs: 250,       // dt maksimum per frame; tab yang lama tersembunyi tidak memicu ratusan tick sekaligus
  renderDist: 96,        // mob lebih jauh dari ini (blok) tidak digambar
  gravity: 0.08,         // percepatan jatuh per tick (Java)
  drag: 0.98,            // redaman vertikal per tick (Java)
  groundFriction: 0.546, // redaman horizontal di tanah per tick (0,6 x 0,91, Java)
  airFriction: 0.91,     // redaman horizontal di udara per tick
  jumpSpeed: 0.42,       // kecepatan lompat (blok/tick), mampu naik 1 blok
  // Serangan pemain (Java: serangan tangan kosong, LivingEntity.hurt, knockback, PanicGoal)
  attackDamage: 1,       // kerusakan tangan kosong
  critMul: 1.5,          // critical hit (pemain sedang jatuh, tidak lari) = kerusakan x1,5
  knockback: 0.4,        // dorongan menjauhi penyerang (blok/tick), meluruh oleh gesekan
  hurtTicks: 10,         // lama kedip merah setelah terluka (hurtTime Java)
  hurtAlpha: 0.3,        // kekuatan warna merah saat kedip (overlay Java)
  panicTicks: 100,       // lari panik selama ini setelah terluka (lastHurtByMob = 5 detik)
  panicRange: 5,         // PanicGoal: titik lari acak <= 5 blok
  panicLegTicks: 60,     // satu tujuan lari dipakai paling lama sekian tick, lalu dipilih lagi
  deathTicks: 20,        // LivingEntity.tickDeath: 20 tick roboh, lalu asap (poof) dan hilang
  // Despawn alami (hanya mob yang tipenya despawn = true dan tidak persistent):
  despawn: {
    instantDist: 128,    // lebih jauh dari pemain: hilang seketika
    randomDist: 32,      // antara randomDist dan instantDist: peluang hilang tiap tick
    chance: 1 / 800,     // peluang per tick (1 dari 800)
    minAgeTicks: 600     // baru boleh hilang acak setelah hidup 30 detik
  }
};
