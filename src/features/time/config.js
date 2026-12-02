// Konfigurasi waktu dunia ala Minecraft Java (https://minecraft.wiki/w/Daylight_cycle). 1 hari = 24000 tick = 20 menit nyata.
// Tick 0 = matahari terbit (06:00), 6000 = tengah hari, 12000-13000 = senja, 13000-23000 = malam, 23000-24000 = fajar.
// Warna langit/kabut malam tidak diatur di sini: dihitung dari sudut langit dengan rumus Minecraft (lihat world-clock.js).
export const TimeConfig = Object.freeze({
  dayTicks: 24000,
  tickRate: 20,          // tick per detik nyata (20 = 1 hari 20 menit)
  startTime: 0,          // waktu saat game dimulai: awal siang, seperti dunia baru Minecraft
  cycle: true,           // false = waktu berhenti (seperti gamerule doDaylightCycle false)
  skyDarkMax: 11,        // pengurangan cahaya langit maksimum saat malam: 15 - 11 = level 4 (Wiki Light)
  gamma: 0.5,            // pengaturan Brightness Minecraft: 0 = Moody-gelap, 0,5 = bawaan, 1 = Bright (malam sekitar 0,29)
  moonPhases: ["full_moon", "waning_gibbous", "third_quarter", "waning_crescent", "new_moon", "waxing_crescent", "first_quarter", "waxing_gibbous"],
  // Nama waktu untuk /time set <nama> (nilai Minecraft). Tambah baris untuk nama baru.
  presets: Object.freeze({ sunrise: 23000, day: 1000, noon: 6000, sunset: 12000, night: 13000, midnight: 18000 })
});
