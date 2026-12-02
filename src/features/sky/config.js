// Warna langit dan kabut siang hari (biome plains, nilai Minecraft). Dipakai bersama oleh langit dan blok
// agar tepi dunia menyatu dengan cakrawala. Ganti angka di sini untuk menyamakan dengan sumber lain.
export const SkyConfig = Object.freeze({
  sky: [0.471, 0.655, 1.0],      // 0x78A7FF
  fog: [0.753, 0.847, 1.0],      // 0xC0D8FF
  // Void (Java): makin dalam di bawah dunia, langit dan kabut menggelap sampai hitam (pengali d^2, seperti
  // FogRenderer: d = (yMata - dasar) / jarak). Berlaku di semua mode permainan dan juga saat layar kematian.
  voidFadeY: -4,                 // mata di atas ini = tidak menggelap; di bawahnya mulai menggelap
  voidBlackY: -26,               // mata di bawah ini = hitam penuh (titik mati void = WorldConfig.respawnY -30)
  // Di bawah cakrawala dunia (permukaan y = 0) bagian bawah layar menjadi "cakram void" gelap (SkyRenderer Java)
  voidHorizonY: -4,              // = dasar dunia (WorldConfig.minY): mata di bawah lapisan tanah paling bawah
  voidHorizonBlend: 1,           // jarak (blok) peralihan halus agar tidak muncul tiba-tiba (Java: langsung)
  voidDiscColor: [0, 0, 0],      // cakram void: gelap gulita (tanpa biru/ungu)
  voidFog: [0.2, 0.2, 0.2],      // kabut di bawah dunia: abu-abu netral (sisi bawah dunia memudar ke sini sebelum cakram hitam, seperti Java)
  voidDim: 0.05,                 // di bawah dunia: langit di atas cakrawala dan awan hanya tersisa segini (0 = hitam, 1 = normal)
  // Gradasi kubah (Java): cakram langit di tinggi 16 blok di atas mata, dikabuti linear 0..jarak render. Pada sudut elevasi e
  // jaraknya 16 / sin(e), jadi porsi kabut = 16 / (sin(e) x jarak render): pita cakrawala lebar dan halus, tipis sampai zenith.
  domeHeight: 16,
  domeFogEnd: 192,               // jarak render (blok) bila pemanggil tidak memberi (12 chunk)
  fogStartRatio: 0.75,           // kabut mulai pada 75% jarak akhir (jarak akhir = FogEnd di features/blocks/config.js)
  // Bintang malam (Minecraft Wiki "Stars": 1500 bintang, kotak kecil di jarak 100 yang berputar bersama langit)
  stars: Object.freeze({
    count: 1500,
    seed: 10842,         // seed bintang Minecraft; sama = susunan langit sama tiap main
    distance: 100,
    sizeMin: 0.15,       // setengah sisi kotak (blok pada jarak 100), 0,15..0,25 seperti Minecraft
    sizeMax: 0.25,
    minPx: 1.5,          // ukuran minimal di layar (piksel); Minecraft sekitar 1 piksel di 360p, jadi titik kecil bukan kotak besar
    twinkle: 0.85,       // kedalaman kedip: 0 = tidak berkedip, 1 = padam penuh
    twinkleSpeedMin: 1.2, // rad/dtk (sekitar 1 kedip tiap 5 dtk)
    twinkleSpeedMax: 4.0, // sekitar 1 kedip tiap 1,5 dtk
    brightnessMin: 0.8,  // di Minecraft semua bintang sama terang; sedikit variasi saja (puncak = 0,5 x 0,5 = 0,25 abu-abu)
    brightnessMax: 1.0
  })
});
