// Tata letak layar container chest (px GUI = piksel tekstur Minecraft; tekstur generic_54.png, 176 lebar).
// Posisi slot = pojok kiri-atas ikon 16x16, angka Minecraft Java: chest dari y 18, tas 82 px di atas dasar, hotbar 24 px di atas dasar.
export const PANEL_W = 176;
export const SLOT = 18;
export const COLS = 9;
export const TEX = "assets/gui/container/generic_54.png";
export const TITLE_COLOR = "#404040";
export const CLOSE = { size: 16, gap: 3, dy: 4 };   // tombol X di kanan atas panel (sama dengan layar inventory)

// rows = jumlah baris chest (3 = single, 6 = double)
export function layout(rows) {
  const h = 114 + rows * SLOT;
  return {
    rows, h,
    topH: rows * SLOT + 17,            // bagian atas tekstur (judul + baris chest); sisanya 96 px dari y = 126 di tekstur
    title: { x: 8, y: 6 },
    invLabel: { x: 8, y: h - 94 },
    chest: { x: 8, y: 18 },
    main: { x: 8, y: h - 82 },
    hotbar: { x: 8, y: h - 24 }
  };
}
