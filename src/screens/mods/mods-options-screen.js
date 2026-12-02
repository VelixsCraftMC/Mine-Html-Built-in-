import { UiScreen, heading, buttonRow, space } from "../../ui/ui-kit.js";
import { ModMenuConfig as C, MM_OPTIONS } from "./mods-config.js";

// Mod Menu Options (gear di detail Mod Menu): semua opsi Mod Menu, dikelompokkan (List, Details, Counting, Other), dua tombol per baris.
// Setiap tombol berganti nilai saat ditekan dan langsung tersimpan (mods-config.js). Opsi yang belum berlaku di MineHTML abu-abu dengan
// tooltip penjelasan. Isi bergulir otomatis. Done kembali ke layar Mods; Reset mengembalikan semua opsi ke bawaan.
export class ModsOptionsScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Mod Menu Options", footer: "bottom" });
    const cell = opt => ({
      label: () => C.text(opt), tip: opt.tip,
      onClick: opt.enabled === false ? null : () => { C.toggle(opt.key); this.refresh(); },
      note: opt.enabled === false ? "Not available in this version." : undefined
    });
    const body = [];
    for (const group of [...new Set(MM_OPTIONS.map(o => o.group))]) {
      body.push(heading(group));
      const opts = MM_OPTIONS.filter(o => o.group === group);
      for (let i = 0; i < opts.length; i += 2) body.push(buttonRow(opts.slice(i, i + 2).map(cell)));
    }
    body.push(space(6));
    this.setBody(body);
    this.setFooter([{ label: "Done", onClick: () => this.back() }, { label: "Reset", onClick: () => { C.reset(); this.refresh(); } }]);
  }

  back() { this.ctx.screens.replace("mods"); }
}
