// Semua angka Free Cam ada di sini (kecepatan dasar dikali Controls > Free Cam Speed).
export const FreeCamConfig = Object.freeze({
  speed: 10.89,        // blok/detik, sama dengan terbang kreatif
  sprintMul: 2,        // lari (toggle sprint) = 2x
  accTauMs: 110,       // konstanta waktu kecepatan menyusul target: gerak mengalir, tidak patah
  longPressMs: 450,    // tahan tombol Cam selama ini = kunci / lepas kunci posisi kamera
  returnChunks: 12,    // menjauh sejauh ini (chunk, horizontal) dari karakter = kamera otomatis kembali
  returnTauMs: 110,    // konstanta waktu kamera meluncur kembali ke mata karakter
  returnDone: 0.2,     // jarak (blok) ke mata karakter yang dianggap sudah sampai
  half: 0.2,           // setengah sisi kotak kamera saat Pass Through Blocks OFF
  stepMax: 0.25,       // gerak maksimum per sub-langkah tabrakan (mencegah menembus blok pada kecepatan tinggi)
  minY: -64,           // batas bawah / atas ketinggian kamera
  maxY: 512,
  trackMinDist: 1.5,   // kamera terkunci mode Follow: lebih dekat dari ini tidak membidik karakter (arah dibiarkan)
  trackHeight: 0.9     // bagian tinggi mata karakter yang dibidik (dada-kepala)
});
