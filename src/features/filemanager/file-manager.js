import { GameFS } from "../../core/storage/game-fs.js";
import { el, C, FONT, sizeText } from "./fm-style.js";
import { FmWindow } from "./fm-window.js";
import { FmModel } from "./fm-model.js";
import { FmList } from "./fm-list.js";
import { FmToolbar } from "./fm-toolbar.js";
import { FmActions } from "./fm-actions.js";
import { closeMenu } from "./fm-menu.js";
import { dialog } from "./fm-dialog.js";

const QUICK = [["\u{1F3E0}", "Game folder", ""], ["\u{1F9E9}", "mods", "mods"], ["\u{1F9F9}", ".cache", ".cache"], ["\u{1F5C2}\uFE0F", "data", "data"]];
let current = null;

export const isFileManagerOpen = () => !!current;
export function closeFileManager() { if (current) current.win.close(); }

// File Manager: jendela mengambang bergaya File Explorer Windows untuk folder game (minecraft_html/). Dipakai terutama saat perangkat tidak bisa
// membuka folder asli (browser / Android tanpa akses penyimpanan): pemain bisa menjelajah, membuat folder/berkas, mengganti nama, menyalin,
// memotong, menghapus, mengedit teks, mengimpor/mengekspor berkas, melihat isi .hm, dan membersihkan cache.
// opts: { path?: folder awal, onChange?(daftar jalur): berkas berubah, onClose?() }. Mengembalikan { win, model }.
export function openFileManager(opts = {}) {
  if (current) { current.win.root.style.zIndex = "20000"; current.model.go(opts.path || "").then(() => current && current.win.root.focus()); return current; }
  const model = new FmModel({ start: "", onChange: opts.onChange });
  const win = new FmWindow("File Manager \u2014 minecraft_html", { onClose: () => { list.dispose(); bar.dispose(); off(); current = null; if (opts.onClose) opts.onClose(); } });
  const actions = new FmActions(model, win);
  const list = new FmList(model, win, actions);
  actions.list = list;
  const bar = new FmToolbar(model, actions);

  const side = el("div", `width:150px;flex:none;border-right:1px solid ${C.line};background:#fafafa;padding:6px 0;overflow:auto;`);
  for (const [icon, label, path] of QUICK) {
    const r = el("div", "display:flex;align-items:center;gap:8px;padding:7px 12px;cursor:pointer;white-space:nowrap;");
    r.append(el("span", "font-size:16px;", icon), el("span", "", label));
    r.addEventListener("pointerenter", () => { r.style.background = C.hover; });
    r.addEventListener("pointerleave", () => { r.style.background = "transparent"; });
    r.addEventListener("click", () => model.go(path));
    side.appendChild(r);
  }
  const mid = el("div", "flex:1;min-height:0;display:flex;");
  mid.append(side, list.root);
  const status = el("div", `flex:none;display:flex;gap:16px;align-items:center;padding:3px 10px;background:${C.bar};border-top:1px solid ${C.line};color:${C.dim};font-size:12px;white-space:nowrap;overflow:hidden;`);
  win.body.append(bar.root, mid, status);

  const upd = () => {
    const n = model.sel.size, files = model.selected().filter(e => !e.dir), total = files.reduce((s, e) => s + e.size, 0);
    status.textContent = "";
    status.append(el("span", "", `${model.view().length} items`));
    if (n) status.append(el("span", "", `${n} selected${files.length ? " (" + sizeText(total) + ")" : ""}`));
    if (model.clip) status.append(el("span", "", `${model.clip.paths.length} ${model.clip.cut ? "cut" : "copied"}`));
    status.append(el("span", "margin-left:auto;overflow:hidden;text-overflow:ellipsis;", GameFS.label));
    side.style.display = (win.root ? win.root.clientWidth : 800) < 560 ? "none" : "block";
  };
  const off = model.on(upd);
  win.root.addEventListener("fm-resize", upd);

  win.root.addEventListener("keydown", e => {
    const tag = e.target && e.target.tagName, typing = tag === "INPUT" || tag === "TEXTAREA", ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === "Escape") {
      if (!closeMenu(win) && !dialog.dismiss(win)) { if (win.viewer) win.viewer.close(); else if (!typing) win.close(); }
      e.preventDefault();
    } else if (!typing && !dialog.active(win) && !win.viewer) {
      let used = true;
      if (e.key === "Delete") actions.remove();
      else if (e.key === "F2") actions.rename();
      else if (e.key === "F5") model.refresh();
      else if (e.key === "Enter") { const s = model.selected(); if (s.length === 1) actions.open(s[0]); }
      else if (e.key === "Backspace") model.up();
      else if (ctrl && k === "a") actions.selectAll();
      else if (ctrl && k === "c") actions.copy();
      else if (ctrl && k === "x") actions.cut();
      else if (ctrl && k === "v") actions.paste();
      else used = false;
      if (used) e.preventDefault();
    }
    e.stopPropagation();   // tombol game tidak ikut bereaksi selama jendela ini difokuskan
  });
  win.root.addEventListener("pointerdown", e => { const t = e.target && e.target.tagName; if (t !== "INPUT" && t !== "TEXTAREA") win.root.focus({ preventScroll: true }); });
  win.root.addEventListener("dragover", e => e.preventDefault());
  win.root.addEventListener("drop", e => {
    e.preventDefault();
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) actions.importFiles(Array.from(files));
  });
  current = { win, model };
  upd();
  model.go(opts.path || "").then(() => win.root && win.root.focus({ preventScroll: true }));
  return current;
}
