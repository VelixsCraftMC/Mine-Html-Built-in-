// Gaya + pembantu tampilan File Manager (jendela mengambang bergaya File Explorer Windows). Murni DOM, tanpa CSS eksternal.
export const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Noto Sans", sans-serif';
export const C = Object.freeze({
  bg: "#ffffff", bar: "#f3f3f3", line: "#d9d9d9", text: "#1b1b1b", dim: "#6b6b6b", accent: "#0078d7", sel: "#cce8ff", selLine: "#99d1ff",
  hover: "#e5f3ff", danger: "#c42b1c"
});

export function el(tag, css = "", text = "") {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
}

export const coarse = () => { try { return window.matchMedia("(pointer: coarse)").matches; } catch (err) { return false; } };

// Tombol datar gaya Windows: ikon (emoji) + label
export function flatButton(label, icon, onClick, o = {}) {
  const h = coarse() ? 38 : 28;
  const b = el("button", `display:inline-flex;align-items:center;gap:5px;height:${h}px;padding:0 ${o.compact ? 7 : 10}px;border:1px solid transparent;border-radius:3px;` +
    `background:transparent;color:${C.text};font:13px ${FONT};cursor:pointer;white-space:nowrap;touch-action:manipulation;flex:none;`);
  b.type = "button";
  if (icon) b.appendChild(el("span", "font-size:15px;line-height:1;", icon));
  if (label) b.appendChild(el("span", "", label));
  if (o.title) b.title = o.title;
  b.addEventListener("pointerenter", () => { if (!b.disabled) b.style.background = C.hover; });
  b.addEventListener("pointerleave", () => { b.style.background = "transparent"; });
  b.addEventListener("click", e => { e.stopPropagation(); if (!b.disabled) onClick(e); });
  b.setEnabled = v => { b.disabled = !v; b.style.opacity = v ? "1" : "0.4"; b.style.cursor = v ? "pointer" : "default"; };
  return b;
}

const IMG = ["png", "webp", "jpg", "jpeg", "gif"], AUD = ["ogg", "mp3", "wav"];
export const TEXT_EXT = ["json", "txt", "md", "js", "glsl", "fsh", "vsh", "cfg", "ini", "log", "csv", "xml", "html", "css", "mcmeta", "lang", "properties"];
export const extOf = n => (n.includes(".") ? n.slice(n.lastIndexOf(".") + 1).toLowerCase() : "");
export const kindOf = e => {
  if (e.dir) return "folder";
  const x = extOf(e.name);
  return x === "hm" || x === "zip" ? "archive" : IMG.includes(x) ? "image" : AUD.includes(x) ? "audio" : TEXT_EXT.includes(x) ? "text" : "file";
};
const ICON = { folder: "\u{1F4C1}", archive: "\u{1F4E6}", image: "\u{1F5BC}\uFE0F", audio: "\u{1F3B5}", text: "\u{1F4C4}", file: "\u{1F4C4}" };
export const iconOf = e => (!e.dir && extOf(e.name) === "js" ? "\u{1F4DC}" : !e.dir && extOf(e.name) === "json" ? "\u{1F9FE}" : ICON[kindOf(e)]);

export function typeLabel(e) {
  if (e.dir) return "File folder";
  const x = extOf(e.name);
  return x === "hm" ? "HM mod" : x ? x.toUpperCase() + " file" : "File";
}

export function sizeText(n) {
  if (n < 1024) return n + " B";
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB";
  return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB";
}

export function dateText(ms) {
  if (!ms) return "";
  const d = new Date(ms), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
