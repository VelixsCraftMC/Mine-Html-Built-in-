// Membaca dan memvalidasi skin/jubah unggahan pemain. Hasilnya selalu kanvas 2D siap pakai:
//   skin  = kotak 64n x 64n (skin lama 64x32 otomatis diubah ke format 64x64, lengan/kaki kiri disalin dari kanan)
//   jubah = 64n x 32n (jubah ukuran terpakai 22x17 diletakkan di pojok kiri-atas kanvas 64x32)
// Kegagalan = Error dengan pesan pendek berbahasa Inggris (tampil di layar Skin, seperti pesan Minecraft).
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SCALE = 8;   // sampai 512 px (skin HD 8x)

// Salinan terbalik skin lama (64x32) ke lapisan kiri skin 64x64: [sx, sy, dx, dy, lebar, tinggi] dalam px skin dasar
const LEG = [[4, 16, 20, 48, 4, 4], [8, 16, 24, 48, 4, 4], [0, 20, 24, 52, 4, 12], [4, 20, 20, 52, 4, 12], [8, 20, 16, 52, 4, 12], [12, 20, 28, 52, 4, 12]];
const ARM = [[44, 16, 36, 48, 4, 4], [48, 16, 40, 48, 4, 4], [40, 20, 40, 52, 4, 12], [44, 20, 36, 52, 4, 12], [48, 20, 32, 52, 4, 12], [52, 20, 44, 52, 4, 12]];

const fail = msg => { throw new Error(msg); };

function newCanvas(w, h) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  return cv;
}

// File dari <input type=file> -> HTMLImageElement yang sudah termuat
export function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("No file chosen"));
    if (file.size > MAX_BYTES) return reject(new Error("File is too big (max 2 MB)"));
    if (file.type !== "image/png" && !/\.png$/i.test(file.name || "")) return reject(new Error("File must be a PNG image"));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read this image")); };
    img.src = url;
  });
}

export function normalizeSkin(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, n = w / 64;
  if (!Number.isInteger(n) || n < 1 || n > MAX_SCALE || (h !== w && h !== w / 2)) fail("Skin must be a 64x64 or 64x32 PNG");
  const cv = newCanvas(w, w), g = cv.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  if (h === w) return cv;
  for (const list of [LEG, ARM]) {   // format lama: kaki kiri dan lengan kiri = cermin kanan
    for (const [sx, sy, dx, dy, rw, rh] of list) {
      g.save();
      g.translate((dx + rw) * n, dy * n);
      g.scale(-1, 1);
      g.drawImage(img, sx * n, sy * n, rw * n, rh * n, 0, 0, rw * n, rh * n);
      g.restore();
    }
  }
  return cv;
}

export function normalizeCape(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = w / 22;
  if (Number.isInteger(k) && k >= 1 && k <= MAX_SCALE && h === 17 * k) {   // jubah 22x17 (hanya area terpakai)
    const cv = newCanvas(64 * k, 32 * k), g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0);
    return cv;
  }
  const n = w / 64;
  if (!Number.isInteger(n) || n < 1 || n > MAX_SCALE || h !== w / 2) fail("Cape must be a 64x32 or 22x17 PNG");
  const cv = newCanvas(w, h);
  cv.getContext("2d").drawImage(img, 0, 0);
  return cv;
}

export function toImageData(cv) {
  return cv.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height);
}

// Gambar dari URL/data URL -> kanvas (null bila gagal dimuat)
export function loadCanvas(url) {
  return new Promise(resolve => {
    if (!url) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const cv = newCanvas(img.naturalWidth, img.naturalHeight);
      cv.getContext("2d").drawImage(img, 0, 0);
      resolve(cv);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
