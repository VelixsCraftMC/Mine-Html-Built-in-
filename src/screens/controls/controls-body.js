import { buttonRow, slider } from "../../ui/ui-kit.js";
import { Options } from "../../core/options/options.js";
import { stateLabel, cycleLabel, cycleNext } from "./controls-entries.js";

// Isi layar Controls dan halaman-halamannya dari daftar entri (controls-entries.js): satu fungsi dipakai ControlsScreen dan ControlsPageScreen.
// screen = layar yang memanggil (untuk refresh()). Slider selebar baris; tombol berpasangan kiri-kanan sesuai urutan; entri.wide menimpa aturan itu.
const wide = e => e.wide !== undefined ? e.wide : e.kind === "slider" || e.kind === "link";

export function controlsBody(screen, ctx, entries) {
  const o = ctx.options;
  const commit = e => { if (e.apply) e.apply(ctx); Options.saveControls(o); };
  const cell = e => {
    const c = { tip: e.tip, note: e.note };
    if (e.kind === "slider") return Object.assign(c, { min: e.min, max: e.max, value: () => e.get(o), fmt: e.format, enabled: () => !(e.locked && e.locked(o)), set: v => { e.set(o, v); commit(e); } });
    if (e.kind === "link") return Object.assign(c, { label: e.label, onClick: () => ctx.screens.replace(e.screen) });
    if (e.kind === "cycle") return Object.assign(c, { label: () => cycleLabel(e, o), onClick: () => { cycleNext(e, o); commit(e); screen.refresh(); } });
    if (e.kind !== "toggle") return Object.assign(c, { label: e.label });
    return Object.assign(c, {
      label: () => stateLabel(e, o),
      enabled: () => !(e.locked && e.locked(o)),
      onClick: () => { e.set(o, !e.get(o)); commit(e); screen.refresh(); }   // refresh: tombol lain yang bergantung (Touch Circle, Cinematic Hotbar, Noclip) ikut berubah
    });
  };

  const body = [];
  for (let i = 0; i < entries.length;) {
    if (wide(entries[i])) { body.push(slider(cell(entries[i++]))); continue; }
    const row = [];
    while (row.length < 2 && i < entries.length && !wide(entries[i])) row.push(cell(entries[i++]));
    body.push(buttonRow(row));
  }
  return body;
}
