import { textWidth } from "../../features/chat/pixel-text.js";

// Tata letak screen Dressing Room (gaya layar Debug Options), dalam px GUI. Header: judul + kolom nama berdampingan.
// Tengah (latar daftar): pratinjau 3D di kiri, tombol di kanan. Footer: Done. Total muat di layar sentuh 240 x 190 px GUI.
export const TITLE = "Dressing Room";
export const HEAD_H = 33;
export const FOOT_H = 33;
export const FIELD = { w: 115, h: 20, y: 7 };   // kolom nama (placeholder "Player Name")
export const DONE = { w: 150, h: 20 };          // di footer, y = gh - 27 seperti tombol footer Debug Options

export const BLOCK_W = 236;                       // pratinjau + tombol
export const BLOCK_H = 102;
export const MIN_H = HEAD_H + FOOT_H + BLOCK_H + 8;
export const PREVIEW = { x: 0, y: 0, w: 84, h: 102 };
export const STATUS = { x: 92, y: 78, w: 144 };   // baris pesan (di bawah tombol jubah)

const BW = 70;                                    // lebar tombol setengah
const X1 = 92, X2 = 166;                          // dua kolom tombol di sisi kanan
export const ITEMS = Object.freeze([
  { id: "wide", x: X1, y: 0, w: BW, label: "Wide (Steve)" },
  { id: "slim", x: X2, y: 0, w: BW, label: "Slim (Alex)" },
  { id: "skin", x: X1, y: 24, w: BW, label: "Upload Skin" },
  { id: "skin_reset", x: X2, y: 24, w: BW, label: "Default Skin" },
  { id: "cape", x: X1, y: 48, w: BW, label: "Upload Cape" },
  { id: "cape_toggle", x: X2, y: 48, w: BW, label: "Remove Cape" }
]);

// Judul + kolom nama berdampingan di tengah header
export function headerLayout(gw) {
  const tw = textWidth(TITLE), group = tw + 10 + FIELD.w, left = Math.floor((gw - group) / 2);
  return { titleX: left, titleY: FIELD.y + Math.floor((FIELD.h - 10) / 2), titleW: tw, fieldX: left + tw + 10 };
}
