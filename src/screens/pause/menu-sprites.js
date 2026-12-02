// Pemuat sprite menu (assets/gui/sprites/<nama>.png) + penggambar tombol sembilan-irisan (nine_slice, tepi 3 px, ubin).
import { assetUrl } from "../../core/assets/asset-path.js";

const DIR = "assets/gui/sprites/";
const cache = new Map();

// Mengembalikan { img, ready }. cb dipanggil begitu gambar siap (langsung bila sudah siap).
export function sprite(name, cb) {
  const url = assetUrl(`${DIR}${name}.png`);   // sprite yang isinya sama berbagi satu gambar
  let e = cache.get(url);
  if (!e) {
    const img = new Image();
    e = { img, ready: false, waiters: [] };
    const done = () => {
      if (e.ready) return;
      e.ready = true;
      const w = e.waiters;
      e.waiters = [];
      for (let i = 0; i < w.length; i++) w[i]();
    };
    // decode() di luar utas utama: drawImage pertama tidak lagi menahan frame untuk mengurai PNG
    img.onload = () => (img.decode ? img.decode().then(done, done) : done());
    img.src = url;
    cache.set(url, e);
  }
  if (cb) { if (e.ready) cb(); else e.waiters.push(cb); }
  return e;
}

// Menggambar tekstur tombol 200x20 ke kanvas berukuran w x h (px GUI): sudut tetap, tepi dan tengah diubin.
export function drawNineSlice(g, img, w, h, b = 3) {
  const sw = img.width, sh = img.height, mw = sw - 2 * b, mh = sh - 2 * b;
  const tile = (sx, sy, sW, sH, dx, dy, dW, dH) => {
    for (let y = 0; y < dH; y += sH) {
      for (let x = 0; x < dW; x += sW) {
        const cw = Math.min(sW, dW - x), ch = Math.min(sH, dH - y);
        g.drawImage(img, sx, sy, cw, ch, dx + x, dy + y, cw, ch);
      }
    }
  };
  tile(b, b, mw, mh, b, b, w - 2 * b, h - 2 * b);
  tile(b, 0, mw, b, b, 0, w - 2 * b, b);
  tile(b, sh - b, mw, b, b, h - b, w - 2 * b, b);
  tile(0, b, b, mh, 0, b, b, h - 2 * b);
  tile(sw - b, b, b, mh, w - b, b, b, h - 2 * b);
  tile(0, 0, b, b, 0, 0, b, b);
  tile(sw - b, 0, b, b, w - b, 0, b, b);
  tile(0, sh - b, b, b, 0, h - b, b, b);
  tile(sw - b, sh - b, b, b, w - b, h - b, b, b);
}

const WARM = ["button", "button_disabled", "button_highlighted", "slider", "slider_highlighted", "slider_handle", "slider_handle_highlighted"];
const BACKS = ["inworld_menu_background", "inworld_menu_list_background", "inworld_header_separator", "inworld_footer_separator"];
let primed = false;

// Memanaskan sprite widget dan latar menu (dipanggil saat CPU senggang): gambar sudah terunduh dan terurai saat menu dibuka
export function primeMenuAssets() {
  if (primed) return;
  primed = true;
  for (const n of WARM) sprite("widget/" + n);
  for (const n of BACKS) {
    const img = new Image();
    img.src = assetUrl("assets/gui/" + n + ".png");   // URL sama dengan latar CSS MenuChrome: dipakai dari cache peramban
    if (img.decode) img.decode().catch(() => {});
  }
}
