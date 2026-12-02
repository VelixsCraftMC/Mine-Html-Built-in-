// Kelas dasar elemen yang bisa ditaruh di UiSurface (daftar bergulir atau footer).
// Elemen baru: turunkan kelas ini, isi h di measure(), buat DOM di mount(), atur posisi di place(), gambar di show(true).
// Yang dikelola UiSurface: w (lebar), dx (geseran mendatar dari tepi kiri kolom), y (posisi dalam isi), shown (sedang tampil).
//   reqW    lebar yang diminta (px GUI), 0 = selebar kolom          before / after   ruang tambahan di atas / bawah elemen (px GUI)
// Semua ukuran px GUI, kecuali argumen place() (px perangkat).
export class UiElement {
  constructor(o = {}) {
    this.h = 0;
    this.w = 0; this.dx = 0; this.y = 0;
    this.reqW = o.w || 0;
    this.before = o.before || 0;
    this.after = o.after || 0;
    this.shown = false;
    this.layer = null;
  }

  // Dipanggil sekali saat elemen dipasang; layer = elemen DOM tempat kanvas diletakkan
  mount(layer) { this.layer = layer; }

  // Dipanggil saat lebar berubah (w = lebar elemen); wajib mengisi this.h
  measure(w) {}

  // px, py = pojok kiri-atas elemen dalam piksel perangkat (py relatif terhadap isi, bukan layar); k = piksel perangkat per px GUI
  place(k, px, py) {}

  // true = elemen terlihat (atau dekat layar): buat/gambar kanvas. false = disembunyikan (tidak ikut digambar saat di luar layar)
  show(on) { this.shown = on; }

  // Gambar ulang bila keadaan berubah (force = abaikan cache)
  redraw(force) {}

  // gx, gy = titik sentuh relatif pojok kiri-atas elemen (px GUI). Mengembalikan target interaktif atau null:
  //   { enabled, tip?, note?, slidable?, lit(on), tap(gx), drag?(gx), commit?() }
  target(gx, gy) { return null; }

  dispose() { this.layer = null; }
}

// Elemen kosong: ruang antar bagian
export class UiSpacer extends UiElement {
  constructor(h = 8, o = {}) { super(o); this.fixed = h; this.h = h; }
  measure() { this.h = this.fixed; }
}
