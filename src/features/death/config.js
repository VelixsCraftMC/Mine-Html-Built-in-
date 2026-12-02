// Semua angka kematian ala Minecraft Java (satuan: tick, 1 tick = 50 ms). Ubah di sini, bukan di logika.
export const DeathConfig = Object.freeze({
  tickMs: 50,
  spawn: { x: 0, z: 0 },   // titik spawn pemain (x, z): tujuan Respawn dan arah jarum compass
  deathTicks: 20,          // LivingEntity.tickDeath: setelah 20 tick badan hilang dan keluar asap (poof)
  buttonDelayTicks: 20,    // DeathScreen: tombol baru aktif setelah 20 tick (1 detik)
  flipDegrees: 90,         // badan roboh sampai 90 derajat (LivingEntity.getFlipDegrees)
  overlay: [1, 0, 0, 0.3], // OverlayTexture merah: 30% merah dicampur ke warna asli (tampak merah muda pada kulit)
  voidMessage: "outOfWorld",
  poof: {
    count: 20,             // LivingEntity.makePoofParticles: 20 partikel
    speed: 0.02,           // sebaran kecepatan awal (gaussian)
    spreadXZ: 0.2,         // sebaran posisi: lebar kotak tabrak pose DYING pemain (0,2)
    spreadY: 0.2,          // sebaran tinggi (0,2)
    max: 256               // batas partikel hidup
  }
});
