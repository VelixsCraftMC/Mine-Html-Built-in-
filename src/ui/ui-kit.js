import { UiLabel } from "./ui-label.js";
import { UiRow } from "./ui-controls.js";
import { UiSpacer } from "./ui-element.js";
import { BTN_GAP } from "./ui-metrics.js";

// Satu pintu untuk semua yang dibutuhkan saat membuat screen: cukup impor dari berkas ini
// (UiScreen, text, heading, buttonRow, button, slider, space, FOOTERS, ...).
export { UiScreen } from "./ui-screen.js";
export { UiElement, UiSpacer } from "./ui-element.js";
export { UiLabel, richText } from "./ui-label.js";
export { UiRow } from "./ui-controls.js";
export { UiSurface } from "./ui-surface.js";
export * from "./ui-metrics.js";

// Teks biasa, dipotong per kata sesuai lebar kolom. Penanda: **tebal**  __garis bawah__.
//   text("Halo **dunia**")   text("Judul", { bold: true })   text("Garis", { underline: true, color: "yellow" })
//   o: color, bold, underline, align ("center" | "left"), tip, note, w, before, after
export const text = (str, o = {}) => new UiLabel(Object.assign({}, o, { text: str }));

// Judul bagian daftar: teks tebal bergaris bawah, di tengah, dengan jarak lebih di atasnya
export const heading = (str, o = {}) => new UiLabel(Object.assign({ bold: true, underline: true, before: 8, after: 2 }, o, { text: str }));

// Satu baris tombol / widget; tiap sel = { label, onClick, enabled?, selected?, w? | flex?, tip?, note? } (lihat ui-controls.js).
//   buttonRow([{ label: "Yes", onClick: a }, { label: "No", onClick: b }])           dua tombol sama lebar
//   buttonRow([{ label: "OK", w: 60, onClick: a }, { label: "Cancel", onClick: b }])   satu lebar tetap, sisanya mengisi
//   o: w (lebar baris), gap (jarak antar tombol, bawaan 4)
export const buttonRow = (cells, o = {}) => new UiRow(cells, Object.assign({ gap: BTN_GAP }, o));

// Satu tombol selebar kolom (atau o.w)
export const button = (def, o = {}) => buttonRow([def], o);

// Slider selebar kolom (atau o.w): { min, max, step?, value(), fmt(v) -> teks, set(v), deferred?, enabled?, tip?, note? }
export const slider = (def, o = {}) => buttonRow([def], o);

// Ruang kosong setinggi h px GUI
export const space = (h = 8, o = {}) => new UiSpacer(h, o);
