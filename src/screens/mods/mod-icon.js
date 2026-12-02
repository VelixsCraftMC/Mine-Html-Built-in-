import { assetUrl } from "../../core/assets/asset-path.js";
import { drawSegs, textWidth } from "../../features/chat/pixel-text.js";

const UNKNOWN = "assets/mods/icons/unknown.png";   // ikon cadangan Mod Menu (unknown_icon)
const cache = new Map();   // url -> { img, ok, fail, waiters }

// Pemuat gambar bersama (ikon mod, lembar panah parent). cb dipanggil begitu gambar siap.
export function loadImage(url, cb) {
  let e = cache.get(url);
  if (!e) {
    const img = new Image();
    e = { img, ok: false, fail: false, waiters: [] };
    img.onload = () => { e.ok = true; const w = e.waiters; e.waiters = []; for (let i = 0; i < w.length; i++) w[i](); };
    img.onerror = () => { e.fail = true; const w = e.waiters; e.waiters = []; for (let i = 0; i < w.length; i++) w[i](); };
    img.src = url.startsWith("data:") ? url : assetUrl(url);
    cache.set(url, e);
  }
  if (cb && !e.ok && !e.fail) e.waiters.push(cb);
  return e;
}

function hue(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

// Ikon mod di (x, y) berukuran size px GUI pada konteks 2D g. Urutan: def.icon -> unknown_icon -> kotak berwarna + huruf pertama.
// Ikon besar (64 px) diperkecil halus seperti Mod Menu; ikon kecil (16 px) diperbesar tajam. redraw dipanggil saat gambar selesai dimuat.
export function drawIcon(g, def, x, y, size, redraw) {
  let e = def.icon ? loadImage(def.icon, redraw) : null;
  if (!e || e.fail) e = loadImage(UNKNOWN, redraw);
  if (e.ok) {
    const sharp = e.img.width <= size;
    g.imageSmoothingEnabled = !sharp;
    if (!sharp) g.imageSmoothingQuality = "high";
    g.drawImage(e.img, x, y, size, size);
    g.imageSmoothingEnabled = false;
    return;
  }
  if (!e.fail) return;   // masih memuat
  const h = hue(def.id);
  g.fillStyle = `hsl(${h} 38% 22%)`; g.fillRect(x, y, size, size);
  g.fillStyle = `hsl(${h} 42% 36%)`; g.fillRect(x + 1, y + 1, size - 2, size - 2);
  const ch = (def.name[0] || "?").toUpperCase(), tw = textWidth(ch);
  g.drawImage(drawSegs(document.createElement("canvas"), [{ text: ch, color: "white" }], tw + 1, 10), x + Math.floor((size - tw) / 2), y + Math.floor(size / 2 - 4));
}
