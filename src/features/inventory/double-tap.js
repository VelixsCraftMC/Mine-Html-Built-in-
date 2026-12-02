const WINDOW_MS = 300;   // jeda maksimum antar dua ketukan agar dihitung klik 2x

// Pendeteksi klik 2x murni (tanpa DOM): hit(key) mengembalikan true bila key yang sama diketuk lagi dalam WINDOW_MS.
// Setelah terdeteksi, hitungan di-reset supaya ketukan ke-3 tidak langsung dihitung 2x lagi.
export class DoubleTap {
  constructor(windowMs = WINDOW_MS) {
    this.windowMs = windowMs;
    this.key = null;
    this.at = 0;
  }

  hit(key, now = performance.now()) {
    if (key === this.key && now - this.at <= this.windowMs) {
      this.key = null;
      return true;
    }
    this.key = key;
    this.at = now;
    return false;
  }
}
