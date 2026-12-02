import { el, C, FONT, flatButton, coarse } from "./fm-style.js";

// Bilah navigasi (Back, Forward, Up, Refresh, alamat berupa breadcrumb, kolom cari) + bilah perintah (New, Cut, Copy, Paste, Rename, Delete,
// Import, Export, Select, ⋯). Tombol ikut aktif/mati menurut pilihan dan clipboard (update()).
export class FmToolbar {
  constructor(model, a) {
    this.model = model;
    this.a = a;
    const nav = this.nav = el("div", `display:flex;align-items:center;gap:2px;padding:4px 6px;background:${C.bar};border-bottom:1px solid ${C.line};flex:none;`);
    this.back = flatButton("", "\u2190", () => model.back(), { compact: true, title: "Back" });
    this.fwd = flatButton("", "\u2192", () => model.fwd(), { compact: true, title: "Forward" });
    this.up = flatButton("", "\u2191", () => model.up(), { compact: true, title: "Up" });
    this.refresh = flatButton("", "\u27F3", () => model.refresh(), { compact: true, title: "Refresh" });
    this.addr = el("div", `flex:1;min-width:0;display:flex;align-items:center;height:${coarse() ? 36 : 26}px;margin:0 4px;padding:0 4px;border:1px solid #aaa;background:#fff;overflow:auto;white-space:nowrap;`);
    this.search = el("input", `width:${coarse() ? 110 : 140}px;height:${coarse() ? 36 : 26}px;box-sizing:border-box;padding:0 6px;border:1px solid #aaa;font:13px ${FONT};outline:none;flex:none;`);
    this.search.placeholder = "Search";
    this.search.addEventListener("input", () => { model.filter = this.search.value; model.emit(); });
    this.search.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") { this.search.value = ""; model.filter = ""; model.emit(); this.search.blur(); } });
    nav.append(this.back, this.fwd, this.up, this.refresh, this.addr, this.search);

    const cmd = this.cmd = el("div", `display:flex;align-items:center;gap:1px;padding:3px 6px;background:${C.bar};border-bottom:1px solid ${C.line};flex:none;overflow-x:auto;`);
    const sep = () => el("div", `width:1px;height:20px;background:${C.line};margin:0 4px;flex:none;`);
    this.bNew = flatButton("New", "\u2795", e => a.menuNew(e), { title: "New folder / file" });
    this.bCut = flatButton("", "\u2702\uFE0F", () => a.cut(), { compact: true, title: "Cut" });
    this.bCopy = flatButton("", "\u{1F4CB}", () => a.copy(), { compact: true, title: "Copy" });
    this.bPaste = flatButton("", "\u{1F4E5}", () => a.paste(), { compact: true, title: "Paste" });
    this.bRename = flatButton("", "\u270F\uFE0F", () => a.rename(), { compact: true, title: "Rename (F2)" });
    this.bDelete = flatButton("", "\u{1F5D1}\uFE0F", () => a.remove(), { compact: true, title: "Delete (Del)" });
    this.bImport = flatButton("Import", "\u2B06\uFE0F", () => a.import(), { title: "Import files from this device" });
    this.bExport = flatButton("Export", "\u2B07\uFE0F", () => a.export(), { title: "Download the selected file" });
    this.bSelect = flatButton("Select", "\u2611\uFE0F", () => a.toggleMulti(), { title: "Tap items to select several" });
    this.bMore = flatButton("", "\u22EF", e => a.menuMore(e), { compact: true, title: "More" });
    cmd.append(this.bNew, sep(), this.bCut, this.bCopy, this.bPaste, this.bRename, this.bDelete, sep(), this.bImport, this.bExport, sep(), this.bSelect, this.bMore);
    this.root = el("div", "flex:none;");
    this.root.append(nav, cmd);
    this.off = model.on(() => this.update());
    this.update();
  }

  crumbs() {
    const m = this.model, parts = m.cwd ? m.cwd.split("/") : [];
    this.addr.textContent = "";
    const seg = (label, path, last) => {
      const s = el("span", `padding:2px 5px;cursor:pointer;border-radius:2px;${last ? "font-weight:600;" : ""}`, label);
      s.addEventListener("pointerenter", () => { s.style.background = C.hover; });
      s.addEventListener("pointerleave", () => { s.style.background = "transparent"; });
      s.addEventListener("click", () => m.go(path));
      this.addr.append(s);
      if (!last) this.addr.append(el("span", `color:${C.dim};`, "\u203A"));
    };
    seg("minecraft_html", "", !parts.length);
    parts.forEach((p, i) => seg(p, parts.slice(0, i + 1).join("/"), i === parts.length - 1));
  }

  update() {
    const m = this.model, n = m.sel.size;
    this.back.setEnabled(m.canBack);
    this.fwd.setEnabled(m.canFwd);
    this.up.setEnabled(!!m.cwd);
    for (const b of [this.bCut, this.bCopy, this.bDelete]) b.setEnabled(n > 0);
    this.bRename.setEnabled(n === 1);
    this.bExport.setEnabled(n === 1 && !m.selected()[0].dir);
    this.bPaste.setEnabled(m.canPaste);
    this.bSelect.style.background = this.a.isMulti() ? C.sel : "transparent";
    this.crumbs();
  }

  dispose() { this.off(); }
}
