import { GameFS } from "../../core/storage/game-fs.js";
import { folderSize } from "../../core/storage/fs-ops.js";
import { kindOf, typeLabel, sizeText, dateText } from "./fm-style.js";
import { dialog } from "./fm-dialog.js";
import { showMenu } from "./fm-menu.js";
import { openViewer, MAX_TEXT } from "./fm-viewer.js";

// Semua perintah File Manager (dipakai toolbar, menu klik-kanan, dan papan ketik). Kesalahan apa pun tampil sebagai dialog, tidak pernah melempar ke luar.
export class FmActions {
  constructor(model, win) {
    this.model = model;
    this.win = win;
    this.list = null;   // diisi file-manager.js
  }

  isMulti() { return !!this.list && this.list.multi; }
  names() { return Array.from(this.model.sel); }

  async run(fn) {
    try { return await fn(); } catch (err) { await dialog.message(this.win, { title: "File Manager", text: String((err && err.message) || err) }); return null; }
  }

  async open(entry) {
    const m = this.model;
    if (entry.dir) return m.go(m.path(entry.name));
    const kind = kindOf(entry);
    if (kind !== "file") return this.run(() => openViewer(this.win, m, entry, kind));
    if (entry.size <= MAX_TEXT && await dialog.confirm(this.win, { title: "No viewer for this file", text: `Open "${entry.name}" as text?`, ok: "Open as text" })) return this.run(() => openViewer(this.win, m, entry, "text"));
    return null;
  }

  edit() { const e = this.model.selected()[0]; if (e && !e.dir) this.run(() => openViewer(this.win, this.model, e, "text")); }
  toggleMulti() { this.list.multi = !this.list.multi; this.model.sel.clear(); this.model.emit(); }
  selectAll() { this.model.sel = new Set(this.model.view().map(e => e.name)); this.model.emit(); }
  cut() { if (this.model.sel.size) this.model.cut(this.names()); }
  copy() { if (this.model.sel.size) this.model.copy(this.names()); }
  paste() { return this.run(() => this.model.paste()); }
  rename() { const [n] = this.names(); if (this.model.sel.size === 1) this.list.startRename(n); }
  doRename(old, name) { return this.run(() => this.model.rename(old, name)).then(() => this.model.refresh()); }

  async remove() {
    const names = this.names();
    if (!names.length) return;
    const text = names.length === 1 ? `Delete "${names[0]}"${this.model.selected()[0].dir ? " and everything inside it" : ""}?` : `Delete these ${names.length} items?`;
    if (await dialog.confirm(this.win, { title: "Delete", text: text + "\n\nThis can't be undone.", ok: "Delete", danger: true })) await this.run(() => this.model.remove(names));
  }

  newFolder() { return this.ask("New folder", "New folder", "Create", n => this.model.newFolder(n)); }
  newFile() { return this.ask("New text file", "New file.txt", "Create", n => this.model.newFile(n)); }

  async ask(title, value, ok, fn) {
    const name = await dialog.prompt(this.win, { title, label: "Name", value, ok });
    if (name) await this.run(() => fn(name));
  }

  import() {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = () => { if (input.files && input.files.length) this.importFiles(Array.from(input.files)); };
    input.click();
  }

  importFiles(files) { return this.run(() => this.model.importFiles(files)); }

  async export() {
    const e = this.model.selected()[0];
    if (!e || e.dir) return;
    await this.run(async () => {
      const bytes = await GameFS.readBytes(this.model.path(e.name));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes]));
      a.download = e.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
  }

  async clearCache() {
    const items = await GameFS.list(".cache");
    if (!items.length) return dialog.message(this.win, { title: "Clear cache", text: "The cache is already empty." });
    if (await dialog.confirm(this.win, { title: "Clear cache", text: `Delete ${items.length} item${items.length > 1 ? "s" : ""} in .cache/?\n\nOnly temporary data is removed; your mods and settings are kept.`, ok: "Clear", danger: true })) await this.run(() => this.model.clearCache());
  }

  async properties() {
    const m = this.model, e = m.selected()[0], target = e || { name: m.cwd || "minecraft_html", dir: true, size: 0, mtime: 0 };
    const path = e ? m.path(e.name) : m.cwd;
    const size = target.dir ? await folderSize(path) : target.size;
    await dialog.message(this.win, { title: "Properties", text: `${target.name}\n\nType: ${typeLabel(target)}\nSize: ${sizeText(size)}${target.mtime ? "\nModified: " + dateText(target.mtime) : ""}\nLocation: minecraft_html/${path}`.replace(/\/$/, "") });
  }

  menu(x, y, entry) {
    const m = this.model, one = m.sel.size === 1 && entry, e = entry;
    const common = [{ label: "Cut", icon: "\u2702\uFE0F", onClick: () => this.cut() }, { label: "Copy", icon: "\u{1F4CB}", onClick: () => this.copy() }];
    if (!entry) return showMenu(this.win, x, y, [
      { label: "New folder", icon: "\u{1F4C1}", onClick: () => this.newFolder() }, { label: "New text file", icon: "\u{1F4C4}", onClick: () => this.newFile() }, "-",
      { label: "Paste", icon: "\u{1F4E5}", disabled: !m.canPaste, onClick: () => this.paste() }, { label: "Import files\u2026", icon: "\u2B06\uFE0F", onClick: () => this.import() }, "-",
      { label: "Refresh", icon: "\u27F3", onClick: () => m.refresh() }, { label: "Properties", icon: "\u2139\uFE0F", onClick: () => this.properties() }
    ]);
    const items = [];
    if (one) items.push({ label: e.dir ? "Open" : "Open", icon: "\u{1F4C2}", onClick: () => this.open(e) });
    if (one && !e.dir) items.push({ label: "Edit as text", icon: "\u270F\uFE0F", disabled: e.size > MAX_TEXT, onClick: () => this.edit() });
    if (one && kindOf(e) === "archive") items.push({ label: "Browse contents", icon: "\u{1F4E6}", onClick: () => this.open(e) });
    items.push("-", ...common);
    if (one) items.push({ label: "Rename", icon: "\u2328\uFE0F", onClick: () => this.rename() });
    items.push({ label: "Delete", icon: "\u{1F5D1}\uFE0F", danger: true, onClick: () => this.remove() });
    if (one && !e.dir) items.push("-", { label: "Export (download)", icon: "\u2B07\uFE0F", onClick: () => this.export() });
    if (one) items.push({ label: "Properties", icon: "\u2139\uFE0F", onClick: () => this.properties() });
    return showMenu(this.win, x, y, items);
  }

  menuNew(ev) {
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(this.win, r.left, r.bottom, [{ label: "Folder", icon: "\u{1F4C1}", onClick: () => this.newFolder() }, { label: "Text file", icon: "\u{1F4C4}", onClick: () => this.newFile() }]);
  }

  menuMore(ev) {
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(this.win, r.left, r.bottom, [
      { label: "Select all", icon: "\u2611\uFE0F", onClick: () => this.selectAll() },
      { label: "Edit as text", icon: "\u270F\uFE0F", disabled: !(this.model.sel.size === 1 && !this.model.selected()[0].dir), onClick: () => this.edit() }, "-",
      { label: "Clear cache", icon: "\u{1F9F9}", onClick: () => this.clearCache() },
      { label: "Properties", icon: "\u2139\uFE0F", onClick: () => this.properties() }
    ]);
  }
}
