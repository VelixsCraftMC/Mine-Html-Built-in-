import { UiScreen, text, heading, buttonRow } from "../../ui/ui-kit.js";
import { ENTRIES, MODES, MODE_LABELS } from "../../features/debug/debug-entries.js";
import { ENTRIES as VIDEO } from "../../features/video/video-entries.js";

const WARNING = "These options are for testing purposes only. They may slow down your computer, crash the game, or eat your pet rock.";
const IDS = ENTRIES.map(e => e.id).sort();
const GUI_SCALE = VIDEO.find(e => e.id === "guiScale");   // satu sumber dengan Video Settings

// Layar "Debug Options": dibuka dengan MENAHAN F3 (atau F3+F6 di komputer). Memakai template UiScreen dengan kolom cari:
// peringatan merah, lalu tiap entri = nama + tiga tombol (OFF / In Overlay / Always). Footer: Default profile, Performance profile,
// GUI Scale, Done. Pengaturan disimpan di ctx.debug (disimpan saat layar ditutup).
export class DebugOptionsScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Debug Options", footH: 57, search: { hint: "Search...", onChange: q => this.build(q) } });
    const dbg = ctx.debug;
    const profile = (name, label) => ({
      label, enabled: () => dbg.profile() !== name,
      onClick: () => { dbg.applyProfile(name); this.refresh(); }
    });
    this.setFooter([
      buttonRow([profile("default", "Default profile"), profile("performance", "Performance profile")]),
      buttonRow([{ label: () => GUI_SCALE.text(ctx), onClick: () => GUI_SCALE.next(ctx) }, { label: "Done", onClick: () => ctx.screens.back() }])
    ]);
    this.build("");
  }

  build(query) {
    const dbg = this.ctx.debug, q = query.trim().toLowerCase();
    const rows = IDS.filter(id => !q || id.replace(/_/g, " ").includes(q) || id.includes(q)).flatMap(id => [
      text(id, { align: "left", before: 3 }),
      buttonRow(MODES.map(m => ({ label: MODE_LABELS[m], selected: () => dbg.mode(id) === m, onClick: () => { dbg.setMode(id, m); this.refresh(); } })))
    ]);
    this.setBody([text(WARNING, { color: "red", align: "left" }), heading("Debug Screen Text"), ...rows], true);
  }

  dispose() {
    if (this.ctx && this.ctx.debug) this.ctx.debug.flush();   // simpan pengaturan yang tertunda
    super.dispose();
  }
}
