import { UiScreen, text, heading, button, buttonRow, wrap, TIP_W } from "../../ui/ui-kit.js";
import { ENTRIES, SECTIONS, isEnabled } from "../../features/video/video-entries.js";

// Video Settings (Options > Video Settings...), memakai template UiScreen dengan kolom cari. Isi = ENTRIES di features/video/video-entries.js
// (tombol aktif bila entri punya set/next); entri `wide` selebar kolom (dengan peringatan merah `warn` di bawahnya), lainnya berpasangan.
// Tahan jari / arahkan mouse = tooltip (tip + warn); opsi disabled mendapat catatan abu-abu.
const tipRows = e => [
  ...wrap(e.tip || "", TIP_W).filter(Boolean).slice(0, 6).map(t => ({ text: t })),
  ...(e.warn ? wrap(e.warn, TIP_W).slice(0, 8).map(t => ({ text: t, color: "red" })) : [])
];

export class VideoScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Video Settings", search: { hint: "Search settings...", onChange: q => this.build(q) } });
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.back() }]);
    this.build("");
    this.onFs = () => this.refresh();   // Fullscreen berubah (juga lewat tombol peramban)
    document.addEventListener("fullscreenchange", this.onFs);
  }

  cell(e) {
    const c = this.ctx, tip = tipRows(e), on = isEnabled(e, c);
    const d = { enabled: () => isEnabled(e, c), tip: tip.length ? tip : null, note: "Not available in this version." };
    if (e.type !== "slider") return Object.assign(d, { label: () => e.text(c), onClick: e.next ? () => e.next(c) : null });
    return Object.assign(d, { min: e.min, max: e.max, step: e.step, deferred: e.deferred, value: () => e.value(c), fmt: v => e.fmt(v, c), set: e.set ? v => e.set(c, v) : null });
  }

  // Menyusun ulang daftar menurut kata kunci pencarian
  build(query) {
    const q = query.trim().toLowerCase(), out = [];
    for (const sec of SECTIONS) {
      const list = ENTRIES.filter(e => e.section === sec && (!q || (e.name + " " + (e.keys || "")).toLowerCase().includes(q)));
      if (!list.length) continue;
      out.push(heading(sec));
      let pair = [];
      const flush = () => { if (pair.length) out.push(buttonRow(pair)); pair = []; };
      for (const e of list) {
        if (e.wide) {
          flush();
          out.push(button(this.cell(e)));
          if (e.warn) out.push(text(e.warn, { color: "red", align: "left" }));
        } else if (pair.push(this.cell(e)) === 2) flush();
      }
      flush();
    }
    this.setBody(out, true);
  }

  dispose() {
    document.removeEventListener("fullscreenchange", this.onFs);
    super.dispose();
  }
}
