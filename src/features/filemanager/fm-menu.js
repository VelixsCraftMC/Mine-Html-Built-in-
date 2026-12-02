import { el, C, FONT, coarse } from "./fm-style.js";

// Menu pop-up (klik kanan / tekan lama / tombol New dan ⋯) di dalam jendela. items: [{ label, icon?, onClick, disabled?, danger? } | "-"].
// Tertutup saat mengetuk di luar, menekan Esc, atau memilih item.
export function showMenu(win, x, y, items) {
  closeMenu(win);
  const m = el("div", `position:absolute;z-index:30;min-width:190px;background:#fff;border:1px solid #aaa;box-shadow:0 4px 16px rgba(0,0,0,.3);padding:3px 0;font:13px ${FONT};`);
  m.dataset.fmMenu = "1";
  const rowH = coarse() ? 40 : 28;
  for (const it of items) {
    if (it === "-") { m.appendChild(el("div", `height:1px;background:${C.line};margin:3px 0;`)); continue; }
    const r = el("div", `display:flex;align-items:center;gap:8px;height:${rowH}px;padding:0 14px 0 10px;color:${it.disabled ? "#aaa" : it.danger ? C.danger : C.text};cursor:${it.disabled ? "default" : "pointer"};white-space:nowrap;`);
    r.append(el("span", "width:18px;text-align:center;", it.icon || ""), el("span", "", it.label));
    if (!it.disabled) {
      r.addEventListener("pointerenter", () => { r.style.background = C.hover; });
      r.addEventListener("pointerleave", () => { r.style.background = "transparent"; });
      r.addEventListener("click", e => { e.stopPropagation(); closeMenu(win); it.onClick(); });
    }
    m.appendChild(r);
  }
  win.root.appendChild(m);
  const rb = win.root.getBoundingClientRect();
  const w = m.offsetWidth || 200, h = m.offsetHeight || items.length * rowH;
  m.style.left = Math.max(2, Math.min(x - rb.left, rb.width - w - 2)) + "px";
  m.style.top = Math.max(2, Math.min(y - rb.top, rb.height - h - 2)) + "px";
  const off = e => { if (!m.contains(e.target)) closeMenu(win); };
  setTimeout(() => document.addEventListener("pointerdown", off, true), 0);
  win.menu = { el: m, off };
}

export function closeMenu(win) {
  if (!win.menu) return false;
  document.removeEventListener("pointerdown", win.menu.off, true);
  win.menu.el.remove();
  win.menu = null;
  return true;
}
