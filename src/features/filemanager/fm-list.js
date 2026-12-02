import { el, C, FONT, coarse, iconOf, typeLabel, sizeText, dateText } from "./fm-style.js";

const HEAD = [["name", "Name"], ["mtime", "Date modified"], ["type", "Type"], ["size", "Size"]];

// Daftar berkas (tabel): klik = pilih, Ctrl/Shift = banyak, klik dua kali / ketuk dua kali = buka, tekan lama / klik kanan = menu,
// klik judul kolom = urut, mode "Select" (tombol di toolbar) = tiap ketukan menambah/mencabut pilihan.
// Kolom Date modified dan Type disembunyikan di jendela sempit. actions: { open(entry), menu(x, y, entry|null) }
export class FmList {
  constructor(model, win, actions) {
    this.model = model;
    this.win = win;
    this.actions = actions;
    this.multi = false;      // mode pilih banyak lewat ketukan
    this.anchor = null;
    this.rename = null;
    const root = this.root = el("div", `flex:1;min-height:0;display:flex;flex-direction:column;background:${C.bg};`);
    this.head = el("div", `display:grid;flex:none;border-bottom:1px solid ${C.line};background:#fff;color:${C.dim};font-size:12px;`);
    this.scroll = el("div", "flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;");
    root.append(this.head, this.scroll);
    this.scroll.addEventListener("pointerdown", e => { if (e.target === this.scroll) { this.model.sel.clear(); this.model.emit(); } });
    this.scroll.addEventListener("contextmenu", e => { e.preventDefault(); if (e.target === this.scroll) this.actions.menu(e.clientX, e.clientY, null); });
    this.off = model.on(() => this.render());
    win.root.addEventListener("fm-resize", () => this.render());
  }

  cols() {
    const w = this.scroll.clientWidth || 600;
    return w < 460 ? "1fr 70px" : w < 640 ? "1fr 120px 70px" : "1fr 140px 110px 80px";
  }

  columns() { const n = this.cols().split(" ").length; return n === 2 ? [0, 3] : n === 3 ? [0, 1, 3] : [0, 1, 2, 3]; }

  render() {
    const m = this.model, tpl = this.cols(), idx = this.columns(), rowH = coarse() ? 42 : 28;
    this.head.style.gridTemplateColumns = tpl;
    this.head.textContent = "";
    for (const i of idx) {
      const [key, label] = HEAD[i];
      const h = el("div", `padding:5px 8px;cursor:pointer;white-space:nowrap;${i === 3 ? "text-align:right;" : ""}`, label + (m.sort.key === key ? (m.sort.dir > 0 ? "  \u25B2" : "  \u25BC") : ""));
      h.addEventListener("click", () => m.setSort(key));
      this.head.appendChild(h);
    }
    this.scroll.textContent = "";
    const rows = m.view();
    if (!rows.length) this.scroll.appendChild(el("div", `padding:28px;text-align:center;color:${C.dim};`, m.filter ? "No items match your search." : "This folder is empty."));
    rows.forEach(e => this.scroll.appendChild(this.row(e, tpl, idx, rowH, rows)));
  }

  row(e, tpl, idx, rowH, rows) {
    const m = this.model, selected = m.sel.has(e.name), cut = m.clip && m.clip.cut && m.clip.paths.includes(m.path(e.name));
    const r = el("div", `display:grid;grid-template-columns:${tpl};align-items:center;height:${rowH}px;cursor:default;border:1px solid ${selected ? C.selLine : "transparent"};` +
      `background:${selected ? C.sel : "transparent"};opacity:${cut ? 0.5 : 1};box-sizing:border-box;`);
    r.dataset.name = e.name;
    const name = el("div", "display:flex;align-items:center;gap:7px;padding:0 8px;overflow:hidden;white-space:nowrap;");
    if (this.multi) name.appendChild(el("span", `width:16px;height:16px;border:1px solid #777;border-radius:2px;flex:none;background:${selected ? C.accent : "#fff"};color:#fff;font-size:12px;line-height:15px;text-align:center;`, selected ? "\u2713" : ""));
    name.appendChild(el("span", "font-size:17px;flex:none;", iconOf(e)));
    const label = el("span", "overflow:hidden;text-overflow:ellipsis;", e.name);
    name.appendChild(label);
    if (this.rename === e.name) {
      label.remove();
      name.appendChild(this.renameBox(e));
    }
    const cell = (t, right) => el("div", `padding:0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:${C.dim};${right ? "text-align:right;" : ""}`, t);
    const cells = [name, cell(dateText(e.mtime)), cell(typeLabel(e)), cell(e.dir ? "" : sizeText(e.size), true)];
    for (const i of idx) r.appendChild(cells[i]);
    this.bind(r, e, rows);
    return r;
  }

  renameBox(e) {
    const inp = el("input", `flex:1;min-width:60px;padding:2px 4px;border:1px solid ${C.accent};font:13px ${FONT};outline:none;`);
    inp.value = e.name;
    let done = false;
    const finish = async ok => {
      if (done) return;
      done = true;
      this.rename = null;
      if (ok) await this.actions.doRename(e.name, inp.value.trim());
      else this.render();
    };
    inp.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Enter") finish(true); else if (ev.key === "Escape") finish(false); });
    inp.addEventListener("blur", () => finish(true));
    inp.addEventListener("pointerdown", ev => ev.stopPropagation());
    inp.addEventListener("dblclick", ev => ev.stopPropagation());
    setTimeout(() => { inp.focus(); const dot = e.name.lastIndexOf("."); inp.setSelectionRange(0, dot > 0 && !e.dir ? dot : e.name.length); }, 0);
    return inp;
  }

  startRename(name) { this.rename = name; this.render(); }

  pick(e, ev, rows) {
    const m = this.model;
    if (this.multi || ev.ctrlKey || ev.metaKey) {
      if (m.sel.has(e.name)) m.sel.delete(e.name); else m.sel.add(e.name);
      this.anchor = e.name;
    } else if (ev.shiftKey && this.anchor) {
      const names = rows.map(x => x.name), a = names.indexOf(this.anchor), b = names.indexOf(e.name);
      m.sel = new Set(names.slice(Math.min(a, b), Math.max(a, b) + 1));
    } else {
      m.sel = new Set([e.name]);
      this.anchor = e.name;
    }
    m.emit();
  }

  bind(r, e, rows) {
    let timer = 0, long = false, sx = 0, sy = 0, lastTap = 0;
    r.addEventListener("pointerdown", ev => {
      if (ev.button > 0 || this.rename) return;
      long = false; sx = ev.clientX; sy = ev.clientY;
      if (ev.pointerType === "touch") timer = setTimeout(() => {
        long = true;
        if (!this.model.sel.has(e.name)) { this.model.sel = new Set([e.name]); this.model.emit(); }
        this.actions.menu(sx, sy, e);
      }, 520);
    });
    const cancel = ev => { if (ev && Math.abs(ev.clientX - sx) < 8 && Math.abs(ev.clientY - sy) < 8) return; clearTimeout(timer); };
    r.addEventListener("pointermove", cancel);
    r.addEventListener("pointercancel", () => clearTimeout(timer));
    r.addEventListener("pointerup", ev => {
      clearTimeout(timer);
      if (long || ev.button > 0 || this.rename) return;
      const now = performance.now(), second = ev.pointerType === "touch" && now - lastTap < 380;
      lastTap = now;
      if (second && !this.multi) { this.actions.open(e); return; }
      this.pick(e, ev, rows);
    });
    r.addEventListener("dblclick", ev => { if (ev.pointerType !== "touch" && !this.rename) this.actions.open(e); });
    r.addEventListener("contextmenu", ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (!this.model.sel.has(e.name)) { this.model.sel = new Set([e.name]); this.model.emit(); }
      this.actions.menu(ev.clientX, ev.clientY, e);
    });
  }

  dispose() { this.off(); }
}
