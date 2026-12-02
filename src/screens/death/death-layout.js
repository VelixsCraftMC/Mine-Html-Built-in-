// Tata letak layar kematian (DeathScreen Java), dalam px GUI. Tombol dihitung dari pojok kiri-atas tombol Respawn.
export const BTN_W = 200;
export const BTN_H = 20;
export const TITLE = "You Died!";
export const TITLE_SCALE = 2;      // judul digambar 2x lebih besar
export const TITLE_Y = 30;         // y judul dalam skala 2x (= 60 px GUI)
export const MESSAGE_Y = 85;       // pesan kematian ("Steve was killed")
export const SCORE_Y = 100;        // "Score: 0" (angka kuning)
export const BUTTONS_DY = 72;      // tombol pertama: tinggi layar GUI / 4 + 72
export const SCORE_LABEL = "Score: ";

// Latar: gradien merah gelap -> merah muda tua (fillGradient 0x60500000 -> 0xA0803030 Java)
export const BG_TOP = "rgba(80,0,0,0.376)";
export const BG_BOTTOM = "rgba(128,48,48,0.627)";

export const ITEMS = Object.freeze([
  { id: "respawn", x: 0, y: 0, w: BTN_W, label: "Respawn" },
  { id: "title", x: 0, y: 24, w: BTN_W, label: "Title Screen" }
]);
