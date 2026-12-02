import { UiLabel, richText } from "../../ui/ui-kit.js";

// Teks yang isinya bisa diganti saat screen terbuka (angka performa nyata). Tinggi baris tetap: tiap nilai harus muat satu baris,
// karena UiSurface hanya mengukur ulang saat lebar berubah. Gambar ulang hanya bila teks benar-benar berubah.
export class LiveLabel extends UiLabel {
  constructor(o = {}) {
    super(o);
    this.base = o;
    this.cur = o.text == null ? "" : String(o.text);
  }

  set(str) {
    str = String(str);
    if (str === this.cur) return;
    this.cur = str;
    this.segs = richText(str, this.base);
    this.measure(this.w);   // bungkus ulang baris; bila tampil, kanvas digambar ulang dan diletakkan lagi
  }
}
