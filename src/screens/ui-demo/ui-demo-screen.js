import { UiScreen, FOOTERS, text, heading, buttonRow, button, slider, space } from "../../ui/ui-kit.js";

const LABEL = { bottom: "Footer Bottom", top: "Footer Top", none: "No Footer" };
const state = { volume: 50, range: 8, flag: false, pick: 0 };   // bertahan selama game berjalan, supaya terlihat saat pindah layout

// Contoh pemakaian template UI: semua elemen dalam satu screen. Buka: /uidemo [bottom|top|none].
// Salin file ini untuk membuat screen baru; hapus elemen yang tidak perlu.
export class UiDemoScreen extends UiScreen {
  constructor(ctx, params) {
    const footer = params && FOOTERS.includes(params.footer) ? params.footer : "bottom";
    super(ctx, { title: "UI Template", footer });
    this.mode = footer;
    const pick = i => () => { state.pick = i; this.refresh(); };
    const sw = f => () => ctx.screens.replace("ui-demo", { footer: f });

    this.setBody([
      heading("Layout"),
      buttonRow(FOOTERS.map(f => ({ label: LABEL[f], selected: () => this.mode === f, onClick: sw(f), tip: "Switches the screen between footer layouts." }))),

      heading("Text"),
      text("Normal text, **bold text**, __underlined text__, and **__both__**."),
      text("Left aligned text wraps by word when the column is narrow, so long sentences stay inside the screen.", { align: "left" }),
      text("Bold", { bold: true, color: "yellow" }),
      text("Underline", { underline: true, color: "aqua" }),
      text("Hold your finger on this line for a tooltip.", { color: "gray", tip: "Any text can have a tooltip: pass tip: \"...\"." }),

      heading("Buttons"),
      buttonRow([0, 1, 2].map(i => ({ label: "Option " + (i + 1), selected: () => state.pick === i, onClick: pick(i), tip: "Button row: widgets share the row width." }))),
      buttonRow([{ label: "Fixed 60", w: 60, onClick: () => {} }, { label: "Fills the rest", onClick: () => {} }]),
      button({ label: () => "Toggle: " + (state.flag ? "ON" : "OFF"), onClick: () => { state.flag = !state.flag; this.refresh(); }, tip: "The label is a function, so it updates after each tap." }),
      button({ label: "Disabled (no onClick)", tip: "A button without onClick is disabled.", note: "Not available in this version." }),

      heading("Sliders"),
      slider({ min: 0, max: 100, value: () => state.volume, fmt: v => "Volume: " + v + "%", set: v => { state.volume = v; }, tip: "Drag sideways, or tap a spot on the bar." }),
      slider({ min: 2, max: 16, deferred: true, value: () => state.range, fmt: v => "Range: " + v + " Chunks", set: v => { state.range = v; }, tip: "deferred: the value is applied when you lift your finger." }),

      heading("Scroll"),
      ...Array.from({ length: 10 }, (_, i) => button({ label: "List item " + (i + 1), onClick: () => {} })),
      ...(footer === "none" ? [space(6), button({ label: "Done", onClick: () => this.close() })] : [])
    ]);
    this.setFooter([{ label: "Done", onClick: () => this.close() }, { label: "Reset", onClick: () => { state.volume = 50; state.range = 8; state.flag = false; state.pick = 0; this.refresh(); } }]);
  }
}
