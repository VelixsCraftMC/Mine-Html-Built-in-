// Tata letak layar Mods dalam px GUI, diukur dari screenshot Mod Menu (layar 548 x 305 px GUI). Fungsi murni: tidak menyentuh DOM.
// Panel kiri (daftar) selebar gw/2 - 8, panel kanan (detail) mulai 16 px di kanan panel kiri sampai tepi layar, persis rumus Mod Menu.
export const TITLE = "Mods";
export const TITLE_Y = 7;
export const SEARCH_Y = 22, BTN = 20;
export const LIST_TOP = 67;      // atas daftar; pemisah 2 px tepat di atasnya (65-67)
export const FOOT_H = 36;        // bawah daftar = tinggi - 36; pemisah 2 px tepat di bawahnya
export const FILTER_ROW = 16;    // tambahan tinggi header saat opsi filter dibuka
export const LABEL_Y = 51;       // "Showing n mods"
export const DETAIL_ICON_Y = 48; // ikon + nama mod terpilih; kanvas header dimulai 1 px di atasnya (lencana)
export const BUTTONS_Y = 84;     // Website / Issues
export const PANEL_TOP = 108;    // atas panel deskripsi bila ada tombol tautan (pemisah di 106-108)
export const PANEL_TOP_BARE = 86;
export const HINT_Y = [13, 24];  // dua baris petunjuk di kanan-atas ("Drop .hm files here / or tap Add Mod"), juga dipakai untuk pesan
export const MANAGE_H = 24;      // tinggi baris tombol Disable/Enable + Delete di bawah header (hanya mod bukan bawaan)

export function layoutFor(gw, gh, filtersOpen) {
  const paneW = Math.max(100, Math.floor(gw / 2) - 8), rightX = paneW + 16, rightW = Math.max(60, gw - rightX);
  const searchW = Math.max(40, paneW - 54), group = searchW + 3 + BTN, searchX = Math.ceil((paneW - group) / 2);
  const fw = Math.min(110, Math.max(50, Math.floor((gw - 16) / 3))), fx = Math.floor((gw - (fw * 3 + 8)) / 2);   // footer: tiga tombol (Add Mod, Mods Folder, Done)
  const fw4 = Math.min(100, Math.max(44, Math.floor((gw - 16) / 4))), fx4 = Math.floor((gw - (fw4 * 4 + 12)) / 2);
  const rowW = Math.floor((group - 4) / 2);
  return {
    paneW, rightX, rightW, searchW, searchX, filterX: searchX + searchW + 3,
    filterRow: { y: 45, w: rowW, x1: searchX, x2: searchX + rowW + 4 },
    labelY: filtersOpen ? LABEL_Y + FILTER_ROW + 3 : LABEL_Y,
    listTop: LIST_TOP + (filtersOpen ? FILTER_ROW : 0), listBottom: gh - FOOT_H,
    foot: { y: gh - 28, w: fw, x: [fx, fx + fw + 4, fx + 2 * (fw + 4)] },
    foot4: { y: gh - 28, w: fw4, x: [0, 1, 2, 3].map(i => fx4 + i * (fw4 + 4)) },   // empat tombol bila ada "Restart Game"
    hintCx: rightX + Math.floor(rightW / 2)
  };
}
