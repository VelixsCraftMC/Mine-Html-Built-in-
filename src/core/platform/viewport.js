// Ukuran layar yang stabil. Saat papan ketik virtual muncul, sebagian peramban/WebView ikut mengecilkan
// window.innerHeight; game tidak boleh ikut mengecil. Selama ada kolom input yang fokus dan lebar tidak berubah
// (bukan rotasi), penyusutan tinggi diabaikan. Tinggi yang membesar (papan ketik ditutup) langsung diikuti.
let baseW = 0, baseH = 0;

const typing = () => {
  const a = document.activeElement;
  return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
};

function sync() {
  const w = window.innerWidth, h = window.innerHeight;
  if (!baseW || w !== baseW || !typing()) { baseW = w; baseH = h; }
  else if (h > baseH) baseH = h;
}

// Pinch-zoom / zoom halaman: layout viewport tetap, tapi area yang terlihat (visual viewport) mengecil/membesar, sehingga
// elemen position:fixed keluar dari layar. Penawarnya: seluruh UI (canvas + screen) berada di <body>; body diberi
// translate(offset) scale(1/skala) sehingga UI selalu pas mengisi area yang terlihat, ukuran sama seperti tanpa zoom.
// clientX/Y sentuhan berada di koordinat layout, jadi pemakai koordinat mentah (d-pad, geser kamera) memetakannya lewat px/py/dist.
const EPS = 0.01;
const vv = () => (typeof window !== "undefined" && window.visualViewport) || null;

function pinch() {
  const v = vv();
  return v && Math.abs(v.scale - 1) > EPS ? v : null;
}

function applyFrame() {
  if (!document.body) return;
  const v = pinch();
  const st = document.body.style;
  if (!v) { st.transform = ""; st.transformOrigin = ""; return; }
  st.transformOrigin = "0 0";
  st.transform = `translate(${v.offsetLeft}px,${v.offsetTop}px) scale(${1 / v.scale})`;
}

export const Viewport = {
  width() { sync(); return baseW; },
  height() { sync(); return baseH; },
  scale() { const v = pinch(); return v ? v.scale : 1; },           // skala pinch-zoom saat ini (1 = normal)
  px(clientX) { const v = pinch(); return v ? (clientX - v.offsetLeft) * v.scale : clientX; },  // koordinat layout -> koordinat UI
  py(clientY) { const v = pinch(); return v ? (clientY - v.offsetTop) * v.scale : clientY; },
  dist(d) { const v = pinch(); return v ? d * v.scale : d; },       // jarak geser layout -> jarak UI
  applyFrame
};

if (typeof window !== "undefined" && window.visualViewport) {
  window.visualViewport.addEventListener("resize", applyFrame, { passive: true });
  window.visualViewport.addEventListener("scroll", applyFrame, { passive: true });
  window.addEventListener("DOMContentLoaded", applyFrame);
}

// Zoom browser (Ctrl +/-, zoom halaman Android, mode desktop) mengubah devicePixelRatio. Sebagian peramban tidak mengirim
// 'resize' saat hanya dpr yang berubah, padahal skala GUI (hotbar, tombol, menu, chat) dihitung dari dpr. Pantau dpr lewat
// matchMedia lalu kirim 'resize' agar semua pihak (canvas GL, ScreenManager -> HUD) menata ulang dengan ukuran terbaru.
function watchDpr() {
  if (typeof window === "undefined" || !window.matchMedia) return;
  let mq = null;
  const arm = () => {
    if (mq) mq.removeEventListener("change", onChange);
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener("change", onChange);
  };
  const onChange = () => {
    arm();                                  // dpr sudah berubah: pasang pemantau untuk nilai yang baru
    window.dispatchEvent(new Event("resize"));
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))); // innerWidth bisa terlambat satu frame
  };
  arm();
}
watchDpr();
