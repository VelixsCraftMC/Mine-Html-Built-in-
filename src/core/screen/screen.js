// Kelas dasar semua screen. Setiap screen punya satu elemen root (this.root) tempat seluruh DOM-nya
// diletakkan; menutup screen = root dicabut, jadi tidak ada elemen yang tertinggal (anti-leak).
// Root tidak menangkap sentuhan (pointer-events:none): elemen yang interaktif wajib mengaturnya sendiri
// menjadi "auto". Screen modal (menu/pause) cukup mengatur root.style.pointerEvents = "auto".
// Latar gelap layar modal dalam game (menu jeda, inventory): gradien tipis, dunia di belakang masih terlihat.
// Satu sumber supaya semua overlay seragam.
export const MENU_DIM = "linear-gradient(rgba(16,16,16,0.4),rgba(16,16,16,0.48))";

export class Screen {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = "";
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;" +
      "-webkit-tap-highlight-color:transparent;";
    this.root = el;
  }

  // Dipanggil setelah root dipasang ke halaman. params = argumen dari screens.open/push
  onShow(params) {}

  // Dipanggil sebelum screen dibuang
  onHide() {}

  // Dipanggil sesaat setelah onShow dan setiap ukuran/orientasi layar berubah
  onResize(width, height) {}

  // Dipanggil tiap frame selama screen ada di tumpukan
  update(dtMs) {}

  // Subkelas membersihkan miliknya sendiri lalu memanggil super.dispose()
  dispose() {
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    this.root = null;
    this.ctx = null;
  }
}
