import { textWidth } from "../../features/chat/pixel-text.js";
import { wrapSegs } from "../../features/placeholders/wrap-segs.js";
import { formatPlain } from "../../features/placeholders/format-text.js";
import { drawIcon, loadImage } from "./mod-icon.js";
import { badgesOf, drawBadge, drawCount, badgeWidth } from "./mod-badge.js";
import { fit, put } from "./mod-text.js";
import { ModMenuConfig as C } from "./mods-config.js";

// Baris daftar mod (px GUI, ukuran dari screenshot Mod Menu): baris 36 px (ikon 32 + 2 px jarak atas/bawah), kotak terpilih = bingkai
// putih 1 px berlatar hitam, nama putih + lencana, deskripsi abu-abu maksimal 2 baris (kata terakhir "..." bila kepanjangan).
export const ROW_H = 36, ROW_H_COMPACT = 20;
export const ROW_X = 5;        // kiri baris dari tepi panel
export const LIST_PAD = 4;     // jarak atas isi daftar ke baris pertama
export const INDENT = 8;       // geser anak (depth 1)
export const SCROLL_W = 6;
export const rowHeight = () => (C.get("compactList") ? ROW_H_COMPACT : ROW_H);
export const iconSize = () => (C.get("compactList") ? 16 : 32);
export const rowWidth = paneW => Math.max(40, paneW - 15);
const DESC = "#7e7e7e";
const ARROWS = "assets/gui/modmenu/parent_mod.png";   // lembar 64x64: kolom = turun/naik, baris = abu/biru (sorot)

function descLines(def, ctx, maxW) {
  if (def.state === "error") return [{ text: "Failed to load", color: "#ff5555" }];
  if (def.state === "disabled") return [{ text: "Disabled", color: "#ffaa00" }];
  const text = formatPlain(def.description, ctx).replace(/\s+/g, " ").trim();
  if (!text) return [];
  const lines = wrapSegs([{ text, color: "gray" }], maxW).map(l => l.map(s => s.text).join(""));
  if (lines.length <= 2) return lines.map(t => ({ text: t, color: DESC }));
  return [{ text: lines[0], color: DESC }, { text: fit(lines.slice(1).join(" "), maxW), color: DESC }];
}

// st = { selected, hover, iconHover, expanded }; w = lebar baris (px GUI); kanvas w x tinggi baris.
export function drawRow(cv, row, w, st, ctx, redraw) {
  const compact = C.get("compactList"), h = compact ? ROW_H_COMPACT : ROW_H, is = compact ? 16 : 32, def = row.def;
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.imageSmoothingEnabled = false;
  if (st.selected) {
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#000"; g.fillRect(1, 1, w - 2, h - 2);
  }
  const ix = 1, iy = 2;
  drawIcon(g, def, ix, iy, is, redraw);
  if (row.kids > 0 && !compact) {
    if (st.hover || st.iconHover) {
      g.fillStyle = "rgba(144,144,144,0.63)"; g.fillRect(ix, iy, is, is);
      const a = loadImage(ARROWS, redraw);
      if (a.ok) g.drawImage(a.img, st.expanded ? 32 : 0, st.iconHover ? 32 : 0, 32, 32, ix, iy, 32, 32);
    } else drawCount(g, ix + is, iy + is, row.kids);
  }
  const nx = ix + is + 3, ny = compact ? 5 : 2;
  const name = fit(def.name, w - nx - 4);
  put(g, name, "#ffffff", nx, ny);
  if (!C.get("hideBadges")) {
    let bx = nx + textWidth(name) + 3;
    for (const b of badgesOf(def)) {
      const bw = badgeWidth(b.label);
      if (bx + bw > w - 2) break;
      drawBadge(g, bx, ny - 1, b);
      bx += bw + 3;
    }
  }
  if (compact) return;
  const lines = descLines(def, ctx, w - (nx + 4));
  for (let i = 0; i < lines.length; i++) put(g, lines[i].text, lines[i].color, nx + 4, ny + 10 + i * 9);
}
