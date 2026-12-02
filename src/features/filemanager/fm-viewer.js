import { GameFS } from "../../core/storage/game-fs.js";
import { readZip } from "../../core/mods/zip-reader.js";
import { join, uniqueName } from "../../core/storage/fs-ops.js";
import { el, C, FONT, flatButton, kindOf, extOf, sizeText } from "./fm-style.js";
import { dialog } from "./fm-dialog.js";

export const MAX_TEXT = 1 << 20;   // berkas teks yang boleh diedit: sampai 1 MB
const MIME = { png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", ogg: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav" };

// Panel penampil di dalam jendela (menutupi daftar): editor teks (Save / Ctrl+S), pratinjau gambar, pemutar audio, isi arsip .hm/.zip (+ Extract here).
// Mengembalikan { close() -> Promise<boolean> }; win.viewer menunjuk panel aktif supaya Esc menutupnya.
export async function openViewer(win, model, entry, kind = kindOf(entry)) {
  const path = model.path(entry.name);
  const pane = el("div", `position:absolute;inset:0;z-index:10;background:${C.bg};display:flex;flex-direction:column;`);
  const head = el("div", `display:flex;align-items:center;gap:6px;padding:4px 8px;background:${C.bar};border-bottom:1px solid ${C.line};flex:none;overflow-x:auto;`);
  const title = el("div", "flex:1;min-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;", entry.name);
  const body = el("div", "flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto;");
  let urls = [], dirty = false, save = null;
  const v = {
    async close() {
      if (dirty && !(await dialog.confirm(win, { title: "Unsaved changes", text: `Close "${entry.name}" without saving?`, ok: "Discard", danger: true }))) return false;
      urls.forEach(u => URL.revokeObjectURL(u));
      pane.remove();
      if (win.viewer === v) win.viewer = null;
      return true;
    },
    save: () => (save ? save() : null)
  };
  head.append(title);
  const bytes = async () => { const b = await GameFS.readBytes(path); if (!b) throw new Error("File not found."); return b; };
  const blobUrl = (b, type) => { const u = URL.createObjectURL(new Blob([b], { type })); urls.push(u); return u; };

  if (kind === "text") {
    if (entry.size > MAX_TEXT) throw new Error("This file is too large to edit (limit 1 MB).");
    const ta = el("textarea", `flex:1;width:100%;box-sizing:border-box;border:0;outline:none;padding:10px;resize:none;font:13px/1.45 ui-monospace,Consolas,Menlo,monospace;tab-size:2;white-space:pre;overflow:auto;user-select:text;-webkit-user-select:text;`);
    ta.value = new TextDecoder().decode(await bytes());
    ta.spellcheck = false;
    ta.addEventListener("input", () => { if (!dirty) { dirty = true; title.textContent = entry.name + " *"; } });
    ta.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); e.stopPropagation(); v.save(); }
      else if (e.key === "Tab") { e.preventDefault(); document.execCommand("insertText", false, "  "); }
    });
    save = async () => {
      if (extOf(entry.name) === "json") {
        try { JSON.parse(ta.value); } catch (err) {
          if (!(await dialog.confirm(win, { title: "Invalid JSON", text: err.message + "\n\nSave anyway?", ok: "Save anyway" }))) return;
        }
      }
      try { await GameFS.writeText(path, ta.value); } catch (err) { await dialog.message(win, { title: "Could not save", text: String(err.message || err) }); return; }
      dirty = false;
      title.textContent = entry.name;
      model.touched([path]);
      model.refresh();
    };
    head.append(flatButton("Save", "\u{1F4BE}", () => v.save()));
    body.appendChild(ta);
    setTimeout(() => ta.focus(), 0);
  } else if (kind === "image") {
    const img = el("img", "max-width:100%;max-height:100%;object-fit:contain;margin:auto;image-rendering:pixelated;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 50%/16px 16px;");
    img.src = blobUrl(await bytes(), MIME[extOf(entry.name)] || "image/png");
    body.appendChild(img);
  } else if (kind === "audio") {
    const a = el("audio", "margin:auto;width:min(420px,92%);");
    a.controls = true;
    a.src = blobUrl(await bytes(), MIME[extOf(entry.name)] || "audio/ogg");
    body.appendChild(a);
  } else if (kind === "archive") {
    const zip = readZip(await bytes()), names = Array.from(zip.files.values()).sort((a, b) => a.name.localeCompare(b.name));
    title.textContent = `${entry.name}  \u2014  ${names.length} files`;
    head.append(flatButton("Extract here", "\u{1F4C2}", async () => {
      try {
        const dest = join(model.cwd, await uniqueName(model.cwd, entry.name.replace(/\.[^.]*$/, "")));
        for (const e of names) await GameFS.writeBytes(join(dest, e.name), await zip.read(e.name));
        model.touched([dest]);
        await model.refresh();
        await v.close();
      } catch (err) { await dialog.message(win, { title: "Could not extract", text: String(err.message || err) }); }
    }));
    for (const e of names) {
      const row = el("div", `display:flex;justify-content:space-between;gap:12px;padding:5px 12px;border-bottom:1px solid #f0f0f0;font:12.5px ui-monospace,Consolas,Menlo,monospace;`);
      row.append(el("span", "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;", e.name), el("span", `color:${C.dim};flex:none;`, sizeText(e.size)));
      body.appendChild(row);
    }
  }
  head.append(flatButton("Close", "\u2715", () => v.close()));
  pane.append(head, body);
  win.body.appendChild(pane);
  win.viewer = v;
  return v;
}
