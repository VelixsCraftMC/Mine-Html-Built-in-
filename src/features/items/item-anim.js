// Item beranimasi (compass dst.). Teksturnya atlas tegak: N frame persegi bertumpuk (mis. 16 x 512 = 32 frame 16 px).
// Dibaca dari blockstate properties.animation = { kind, frames, offset }:
//   kind    nama pemilih frame (didaftarkan lewat ItemAnim.register, lihat compass-anim.js)
//   frames  jumlah frame di atlas
//   offset  indeks frame untuk "jarum lurus ke depan" (kind compass); frame bertambah searah jarum jam
// Atlas dipotong sekali saat blok dimuat (slice): def.frames = kanvas per frame, def.iconImage = frame 0 (jadi ikon 2D,
// mesh tangan, dan item jatuh tetap memakai gambar persegi biasa). Pemilih frame dipanggil tiap kali ikon/mesh digambar.
const kinds = new Map();
const animated = [];
let src = null;

export const ItemAnim = {
  register(kind, fn) { kinds.set(kind, fn); },

  // source = { player, camera, spawn: { x, z }, skyAngle() } dari app; sebelum dipasang semua item beranimasi diam di frame 0
  bind(source) { src = source; },

  // Memotong def.iconImage (atlas) jadi def.frames bila blockstate punya properties.animation
  slice(def) {
    const a = def.properties.animation, img = def.iconImage;
    if (!a || !img) return;
    const n = a.frames | 0, w = img.width;
    if (n < 2 || img.height < w * n) { console.warn(`[ItemAnim] atlas "${def.id}" bukan ${n} frame persegi bertumpuk, animasi dimatikan`); return; }
    def.anim = a;
    def.frames = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement("canvas");
      c.width = c.height = w;
      c.getContext("2d").drawImage(img, 0, i * w, w, w, 0, 0, w, w);
      def.frames.push(c);
    }
    def.iconImage = def.frames[0];
    animated.push(def);
  },

  // Indeks frame item def sekarang (0 bila tidak beranimasi)
  frameOf(def) {
    if (!def || !def.frames || !src) return 0;
    const fn = kinds.get(def.anim.kind);
    return fn ? fn(def.anim, src) : 0;
  },

  // Tanda frame semua item beranimasi: berubah = layar yang menampilkannya perlu menggambar ulang
  sig() {
    let s = "";
    for (let i = 0; i < animated.length; i++) s += ItemAnim.frameOf(animated[i]) + ",";
    return s;
  }
};
