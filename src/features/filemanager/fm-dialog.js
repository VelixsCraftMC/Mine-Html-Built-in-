import { el, C, FONT, flatButton } from "./fm-style.js";

// Dialog modal DI DALAM jendela (menutup isi jendela dengan lapisan redup). Hanya satu dialog sekaligus.
//   dialog.prompt(win, { title, label?, value?, ok? }) -> Promise<string|null>      dialog.confirm(win, { title, text, ok?, danger? }) -> Promise<boolean>
//   dialog.message(win, { title, text }) -> Promise<void>
function open(win, title, build) {
  return new Promise(resolve => {
    const back = el("div", "position:absolute;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:20;padding:12px;box-sizing:border-box;");
    back.dataset.fmDialog = "1";
    const box = el("div", `background:${C.bg};border:1px solid #777;box-shadow:0 6px 24px rgba(0,0,0,.4);width:100%;max-width:380px;padding:14px;box-sizing:border-box;user-select:text;-webkit-user-select:text;`);
    box.appendChild(el("div", "font-size:15px;font-weight:600;margin-bottom:10px;", title));
    const row = el("div", "display:flex;justify-content:flex-end;gap:8px;margin-top:14px;");
    const done = v => { back.remove(); resolve(v); };
    back.closeWith = done;
    build(box, row, done);
    box.appendChild(row);
    back.appendChild(box);
    back.addEventListener("pointerdown", e => e.stopPropagation());
    win.body.appendChild(back);
  });
}

const solid = (label, onClick, color) => {
  const b = flatButton(label, "", onClick);
  Object.assign(b.style, { background: color, color: "#fff", minWidth: "78px", justifyContent: "center", border: "1px solid transparent" });
  b.addEventListener("pointerenter", () => { b.style.background = color; });
  return b;
};

export const dialog = {
  active: win => win.body.querySelector("[data-fm-dialog]"),
  dismiss(win) { const d = this.active(win); if (d) d.closeWith(null); return !!d; },

  prompt(win, { title, label = "", value = "", ok = "OK" }) {
    return open(win, title, (box, row, done) => {
      if (label) box.appendChild(el("div", `color:${C.dim};margin-bottom:6px;`, label));
      const input = el("input", `width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid #888;font:14px ${FONT};outline:none;`);
      input.value = value;
      input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); done(input.value.trim()); } else if (e.key === "Escape") done(null); });
      box.appendChild(input);
      row.append(solid(ok, () => done(input.value.trim()), C.accent), flatButton("Cancel", "", () => done(null)));
      setTimeout(() => { input.focus(); const dot = value.lastIndexOf("."); input.setSelectionRange(0, dot > 0 ? dot : value.length); }, 0);
    });
  },

  confirm(win, { title, text, ok = "OK", danger = false }) {
    return open(win, title, (box, row, done) => {
      box.appendChild(el("div", "line-height:1.45;white-space:pre-wrap;word-break:break-word;", text));
      row.append(solid(ok, () => done(true), danger ? C.danger : C.accent), flatButton("Cancel", "", () => done(false)));
    }).then(v => !!v);
  },

  message(win, { title, text }) {
    return open(win, title, (box, row, done) => {
      box.appendChild(el("div", "line-height:1.45;white-space:pre-wrap;word-break:break-word;", text));
      row.appendChild(solid("OK", () => done(true), C.accent));
    });
  }
};
