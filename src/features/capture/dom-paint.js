import { Viewport } from "../../core/platform/viewport.js";

// Menyalin tampilan DOM game ke kanvas 2D tanpa pustaka luar. UI game hanya memakai tiga hal: <canvas> (teks, tombol, ikon), div berlatar
// warna / gradien dua warna (MENU_DIM) / satu gambar (sprite, tile, atlas), dan <input> transparan yang teksnya sudah digambar kanvas.
// Itu semua yang digambar di sini. Dua tahap supaya tidak ada yang berubah di tengah jalan:
//   collect(roots, skip)    SINKRON: menelusuri pohon DOM -> daftar operasi gambar (posisi dibaca saat itu juga)
//   paint(g, ops, k)        ASINKRON: menunggu gambar CSS yang belum selesai dimuat, lalu menggambar (k = skala UI -> piksel keluaran)
// Dilewati: display:none, opacity 0, elemen ber-data-nocap (tombol F2 bantu di luar HUD, ShotButton), dan root di parameter skip (HUD saat "Hide").
const NONE = new Set(["transparent", "rgba(0, 0, 0, 0)"]);
const MAX_TILES = 4000;   // pengaman: tile sangat kecil di layar besar
const pnum = v => parseFloat(v) || 0;
const zOf = el => parseInt(el.style && el.style.zIndex, 10) || 0;

// --- fungsi murni (diuji di tools/ui-test) ---

// background-size terhitung -> [lebar, tinggi] tile (px UI). box = kotak asal latar, nw/nh = ukuran asli gambar,
// s = skala transformasi elemen (banyak screen memakai scale(1/dpr): nilai px di CSS harus dikali s; persen sudah relatif ke box)
export function parseSize(str, box, nw, nh, s = 1) {
  const m = (str || "auto").trim();
  if (m === "cover" || m === "contain") {
    const f = (m === "cover" ? Math.max : Math.min)(box.w / nw, box.h / nh);
    return [nw * f, nh * f];
  }
  const t = m.split(/\s+/), one = (v, dim) => (!v || v === "auto" ? null : v.endsWith("%") ? pnum(v) * dim / 100 : pnum(v) * s);
  let w = one(t[0], box.w), h = one(t[1], box.h);
  if (w === null && h === null) return [nw, nh];
  if (w === null) w = h * nw / nh;
  if (h === null) h = w * nh / nw;
  return [w, h];
}

// background-position terhitung -> [ox, oy] relatif ke kotak asal. Persen = (kotak - tile) * persen (aturan CSS); px dikali s
export function parsePos(str, box, tw, th, s = 1) {
  const t = (str || "0% 0%").trim().split(/\s+/), kw = { left: 0, top: 0, center: 50, right: 100, bottom: 100 };
  const one = (v, dim, tile) => {
    if (v === undefined) return (dim - tile) / 2;
    if (v in kw) return (dim - tile) * kw[v] / 100;
    return v.endsWith("%") ? (dim - tile) * pnum(v) / 100 : pnum(v) * s;
  };
  return [one(t[0], box.w, tw), one(t[1] === undefined ? "50%" : t[1], box.h, th)];
}

// background-repeat terhitung ("repeat", "no-repeat", "repeat-x", "repeat no-repeat", ...) -> [ulangX, ulangY]
export function parseRepeat(str) {
  const s = (str || "repeat").trim();
  if (s === "repeat-x") return [true, false];
  if (s === "repeat-y") return [false, true];
  const t = s.split(/\s+/);
  const f = v => v === "repeat" || v === "space" || v === "round";
  return [f(t[0]), f(t.length > 1 ? t[1] : t[0])];
}

// Posisi awal tile sepanjang satu sumbu supaya menutupi [lo, hi]; tanpa ulang = satu tile di origin
export function tileStarts(origin, size, repeat, lo, hi) {
  if (!repeat) return [origin];
  if (!(size > 0)) return [];
  const out = [];
  for (let p = origin + Math.floor((lo - origin) / size) * size; p < hi && out.length < MAX_TILES; p += size) out.push(p);
  return out;
}

// Kotak asal latar (background-origin): border-box / padding-box (bawaan) / content-box, dalam px UI (s = skala transformasi elemen)
function originBox(cs, r, s) {
  const o = cs.backgroundOrigin, b = { x: r.x, y: r.y, w: r.w, h: r.h };
  if (o === "border-box") return b;
  const inset = (a, c) => { b.x += a * s; b.w -= (a + c) * s; };
  inset(pnum(cs.borderLeftWidth), pnum(cs.borderRightWidth));
  b.y += pnum(cs.borderTopWidth) * s; b.h -= (pnum(cs.borderTopWidth) + pnum(cs.borderBottomWidth)) * s;
  if (o === "content-box") {
    inset(pnum(cs.paddingLeft), pnum(cs.paddingRight));
    b.y += pnum(cs.paddingTop) * s; b.h -= (pnum(cs.paddingTop) + pnum(cs.paddingBottom)) * s;
  }
  return b;
}

const rectOf = el => {
  const b = el.getBoundingClientRect();
  return { x: Viewport.px(b.left), y: Viewport.py(b.top), w: Viewport.dist(b.width), h: Viewport.dist(b.height) };
};

export class DomPaint {
  constructor() { this.imgs = new Map(); }   // url -> { img, ok, p }: gambar latar CSS dimuat sekali lalu dipakai ulang

  img(url) {
    let e = this.imgs.get(url);
    if (!e) {
      const img = new Image();
      e = { img, ok: false, p: null };
      e.p = new Promise(res => { img.onload = () => { e.ok = true; res(); }; img.onerror = () => res(); });
      img.src = url;
      this.imgs.set(url, e);
    }
    return e;
  }

  collect(roots, skip = null) {
    const ops = [];
    for (const r of roots) if (r && r !== skip) this.walk(r, 1, ops);
    return ops;
  }

  walk(el, alpha, ops) {
    if (el.dataset && el.dataset.nocap) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none") return;
    const a = alpha * (cs.opacity === "" ? 1 : parseFloat(cs.opacity));
    if (!(a > 0)) return;
    const r = rectOf(el), clip = cs.overflowX !== "visible" || cs.overflowY !== "visible";
    if (clip) ops.push({ t: "clip", ...r });
    if (cs.visibility !== "hidden" && r.w > 0 && r.h > 0) this.self(el, cs, r, a, ops);
    const kids = Array.prototype.slice.call(el.children);
    if (kids.length > 1) kids.sort((p, q) => zOf(p) - zOf(q));   // z-index inline (stabil): ikon HUD z 9999 di atas
    for (const k of kids) this.walk(k, a, ops);
    if (clip) ops.push({ t: "pop" });
  }

  self(el, cs, r, a, ops) {
    const px = /pixelated|crisp/.test(cs.imageRendering), bm = cs.mixBlendMode && cs.mixBlendMode !== "normal" ? cs.mixBlendMode : "";   // bm: crosshair = difference
    if (!NONE.has(cs.backgroundColor)) ops.push({ t: "fill", ...r, a, bm, c: cs.backgroundColor });
    const bi = cs.backgroundImage;
    if (bi && bi !== "none") {
      const m = /url\((["']?)(.*?)\1\)/.exec(bi), cols = bi.startsWith("linear-gradient") ? bi.match(/rgba?\([^)]*\)/g) : null;
      if (m) {
        const s = el.offsetWidth ? r.w / el.offsetWidth : 1;   // skala efektif transformasi (scale(1/dpr), scale(.86), ...)
        ops.push({ t: "img", ...r, a, bm, px, s, e: this.img(m[2]), box: originBox(cs, r, s), size: cs.backgroundSize, pos: cs.backgroundPosition, rep: cs.backgroundRepeat });
      } else if (cols && cols.length > 1) ops.push({ t: "grad", ...r, a, bm, cols });   // gradien vertikal (MENU_DIM)
    }
    if (el.tagName === "CANVAS" && el.width > 0 && el.height > 0) ops.push({ t: "cv", ...r, a, bm, px, el });
  }

  async paint(g, ops, k) {
    await Promise.all(ops.filter(o => o.t === "img" && !o.e.ok).map(o => o.e.p));
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingQuality = "high";
    for (const o of ops) {
      if (o.t === "clip") { g.save(); g.beginPath(); g.rect(o.x, o.y, o.w, o.h); g.clip(); continue; }
      if (o.t === "pop") { g.restore(); continue; }
      g.globalAlpha = o.a;
      g.globalCompositeOperation = o.bm || "source-over";
      if (o.t === "fill") { g.fillStyle = o.c; g.fillRect(o.x, o.y, o.w, o.h); }
      else if (o.t === "grad") {
        const gr = g.createLinearGradient(0, o.y, 0, o.y + o.h);
        o.cols.forEach((c, i) => gr.addColorStop(i / (o.cols.length - 1), c));
        g.fillStyle = gr; g.fillRect(o.x, o.y, o.w, o.h);
      } else if (o.t === "cv") {
        g.imageSmoothingEnabled = !o.px || o.w * k < o.el.width * 0.999 || o.h * k < o.el.height * 0.999;   // diperkecil: halus; diperbesar: tajam bila pixel-art
        try { g.drawImage(o.el, o.x, o.y, o.w, o.h); } catch (err) { /* kanvas tidak terbaca: lewati */ }
      } else if (o.t === "img" && o.e.ok) this.tiles(g, o, k);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  tiles(g, o, k) {
    const img = o.e.img, nw = img.naturalWidth, nh = img.naturalHeight, b = o.box;
    if (!nw || !nh || b.w <= 0 || b.h <= 0) return;
    const [tw, th] = parseSize(o.size, b, nw, nh, o.s), [ox, oy] = parsePos(o.pos, b, tw, th, o.s), [rx, ry] = parseRepeat(o.rep);
    g.imageSmoothingEnabled = !o.px || tw * k < nw * 0.999 || th * k < nh * 0.999;
    g.save();
    g.beginPath(); g.rect(o.x, o.y, o.w, o.h); g.clip();   // latar dipotong di tepi elemen
    const xs = tileStarts(b.x + ox, tw, rx, o.x, o.x + o.w), ys = tileStarts(b.y + oy, th, ry, o.y, o.y + o.h);
    for (const y of ys) for (const x of xs) g.drawImage(img, x, y, tw, th);
    g.restore();
  }

  dispose() { this.imgs.clear(); }
}
