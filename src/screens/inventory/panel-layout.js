// Tata letak panel inventory kreatif (satuan px GUI = piksel tekstur Minecraft). Posisi slot = pojok kiri-atas ikon 16x16,
// persis angka Minecraft Java; bingkai slot 18x18 sudah tergambar di tekstur panel (195 x 136).
export const PANEL_W = 195;
export const PANEL_H = 136;
export const TAB_W = 26;
export const TAB_H = 32;
export const TAB_PITCH = 28;
export const TAB_TOP_Y = -28;               // tab atas: 28 px di atas panel
export const TAB_BOTTOM_Y = PANEL_H - 4;    // tab bawah: menimpa 4 px tepi bawah panel
export const SLOT = 18;
export const COLS = 9;
export const ROWS = 5;                      // baris kisi item yang terlihat
export const GRID = { x: 9, y: 18 };
export const MAIN = { x: 9, y: 54 };        // tas utama 3 baris
export const HOTBAR = { x: 9, y: 112 };
export const DELETE = { x: 173, y: 112 };   // tempat sampah (tab inventory)
export const SCROLLER = { x: 175, y: 18, w: 12, h: 15, track: 112, hitX: 174, hitY: 17, hitW: 14, hitH: 114 };
export const SEARCH = { x: 82, y: 6, w: 80, hitX: 80, hitY: 4, hitW: 89, hitH: 12 };
export const TITLE = { x: 8, y: 6 };
export const TITLE_COLOR = "#404040";
export const DOLL = { x: 73, y: 6, w: 32, h: 43 };
export const ARMOR = [                      // slot armor (kosong) + tangan kiri, hanya gambar penanda
  { x: 54, y: 6, icon: "helmet" }, { x: 54, y: 33, icon: "chestplate" },
  { x: 108, y: 6, icon: "leggings" }, { x: 108, y: 33, icon: "boots" },
  { x: 35, y: 20, icon: "shield" }   // tangan kiri (offhand): satu-satunya yang bisa diisi, slot indeks OFFHAND
];
export const CLOSE = { size: 16, gap: 3, dy: 6 };   // tombol X: kotak 16 px, 3 px di kanan panel, sejajar tab pencarian
export const BOTTOM_NEED = 164;             // tinggi dari atas panel sampai dasar tab bawah
export const TOP_NEED = 28;                 // ruang di atas panel untuk tab atas

// Kotak tab dalam koordinat panel
export function tabRect(def) {
  const x = def.alignRight ? PANEL_W - 1 - TAB_W - TAB_PITCH * (6 - def.column) : TAB_PITCH * def.column;
  return { x, y: def.row === "top" ? TAB_TOP_Y : TAB_BOTTOM_Y, w: TAB_W, h: TAB_H };
}
