import { ICON_RES } from "./entity-item-icon.js";

// Menggambar ikon item ke canvas slot. Ikon yang muat di slot memakai kanvas ICON_RES (16 px GUI). Ikon yang lebih besar dari slot
// (drawModelIcon memperlebar kanvasnya, lihat entity-item-icon.js) ditampilkan dengan ukuran + geseran negatif yang sesuai, jadi
// keluar dari slot ke segala sisi seperti Minecraft Java (bukan dipotong). Posisi left/top slot tidak diubah (margin saja).
// guiPx = ukuran slot ikon (16).
export function paintIcon(cv, src, guiPx = 16) {
  const w = src.width, ratio = w / ICON_RES, off = -(ratio - 1) / 2 * guiPx;
  if (cv.width !== w || cv.height !== w) { cv.width = w; cv.height = w; }
  const g = cv.getContext("2d");
  g.clearRect(0, 0, w, w);
  g.drawImage(src, 0, 0, w, w);
  const st = cv.style;
  st.width = st.height = (guiPx * ratio) + "px";
  st.marginLeft = st.marginTop = off + "px";
}
