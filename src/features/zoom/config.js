// Pengaturan zoom (tombol C di komputer, tombol C di layar sentuh). Yang bisa diubah pemain ada di Controls > Zoom... (controls.zoom*).
export const ZoomConfig = Object.freeze({
  defaultMag: 3,     // perbesaran saat zoom pertama kali dinyalakan (3 = objek tampak 3x lebih besar)
  minMag: 1.25,      // batas terkecil yang bisa diatur lewat roda mouse atau cubit layar
  maxMag: 32,        // batas mutlak terbesar (Controls > Zoom... > Max Zoom memilih batas pemain, 2..32)
  wheelStep: 1.15,   // pengali perbesaran per satu klik roda mouse (C + scroll)
  smoothMs: 80,      // konstanta waktu penyesuaian skala saat roda / cubit mengubahnya di tengah zoom (ruang log)
  snap: 0.002,       // selisih log terakhir yang langsung dianggap sampai (menghindari animasi tanpa akhir)
  sensBlend: 1.25    // custom sensitivity berlaku penuh mulai perbesaran ini (di bawahnya bercampur halus dengan sensitivitas biasa)
});
