const GESTURES = ["pointerup", "touchend", "click", "keydown"]; // gestur yang dihitung browser sebagai aksi pengguna

// Masuk fullscreen + kunci landscape secara otomatis. Browser baru mengizinkannya setelah gestur pertama pengguna
// (sentuh/klik/tombol), jadi dicoba segera lalu diulang di tiap gestur sampai berhasil.
export class OrientationLock {
  static init() {
    let done = false;
    const enter = async () => {
      if (done) return;
      if (navigator.userActivation && !navigator.userActivation.isActive) return; // tanpa gestur, browser pasti menolak
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        }
      } catch (_) { /* belum diizinkan: coba lagi di gestur berikutnya */ }
      try {
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape");
      } catch (_) { /* desktop / browser tanpa dukungan kunci orientasi */ }
      if (!document.fullscreenElement) return;
      done = true;
      GESTURES.forEach(g => window.removeEventListener(g, enter, true));
    };
    GESTURES.forEach(g => window.addEventListener(g, enter, true));
    enter();
  }
}
