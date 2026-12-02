// Konfigurasi cuaca ala Minecraft Java (https://minecraft.wiki/w/Weather). Satuan waktu = tick (20 tick = 1 detik).
// Radius efek cuaca = opsi "Weather Effects Radius" Minecraft 26.x (blok dari kamera). Nilainya dari option.json -> weatherRadius
// (bawaan 3 = paling hemat). Hujan digambar dan percikan dimunculkan hanya di kotak (2r+1) x (2r+1) kolom di sekitar kamera.
export const WeatherConfig = Object.freeze({
  tickMs: 50,
  // Siklus alami (Level.RAIN_DURATION / CLEAR_DURATION): lama hujan dan lama cerah di antara hujan
  rainTicks: [12000, 23999],
  clearTicks: [12000, 179999],
  fadePerTick: 0.01,        // rainLevel naik/turun 0,01 per tick = 5 detik dari cerah ke hujan penuh (dan sebaliknya)
  // Pengali warna saat hujan penuh (rumus Java: ClientLevel.getSkyColor / getCloudColor / FogRenderer)
  skyMix: 0.75,             // langit: campur 75% ke abu-abu (luminans x 0,6)
  skyGray: 0.6,
  cloudMix: 0.95,           // awan: campur 95% x hujan ke abu-abu (luminans x cloudGray), getCloudColor
  cloudGray: 0.6,
  fogDarkRG: 0.5,           // kabut: merah/hijau x (1 - 0,5 x hujan)
  fogDarkB: 0.4,            // kabut: biru x (1 - 0,4 x hujan)
  skyLightLoss: 5 / 16,     // cahaya langit x (1 - 5/16 x hujan) -> blok dan karakter sedikit lebih gelap
  // Garis hujan (rain.png 64 x 256): satu tekstur = 4 blok tinggi, jatuh 3-4 satuan v per 32 tick
  strip: Object.freeze({ vPerBlock: 0.25, speedMin: 3, speedMax: 4, speedDiv: 32 }),
  // Percikan di tanah (partikel "rain" = splash_0..3, rain.json): jumlah per tick pada radius 10 = 100 x hujan^2, diskalakan ke radius sebenarnya
  splash: Object.freeze({ perTickAtR10: 100, max: 192, gravity: 0.06, drag: 0.98, groundDrag: 0.7 })
});
