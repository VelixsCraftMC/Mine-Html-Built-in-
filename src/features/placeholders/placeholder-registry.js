// Placeholder API (port eu.pb4.placeholders): "%namespace:nama%" atau "%namespace:nama argumen%" diganti nilainya saat teks diformat.
//   handler(ctx, argumen) -> string | null   (null = tidak dikenal; teks asli dipertahankan)
// Satu putaran saja: hasil handler tidak diproses ulang, jadi nilai dari luar (mis. nama pemain) tidak bisa menyisipkan placeholder lain.
const ID_RE = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const PATTERN = /%([a-z0-9_.-]+:[a-z0-9_./-]+)(?: ([^%]*))?%/g;

export class PlaceholderRegistry {
  constructor() {
    this.map = new Map();
  }

  register(id, handler) {
    if (!ID_RE.test(id) || typeof handler !== "function") {
      console.warn(`[Placeholders] ditolak: "${id}" (format namespace:nama, handler berupa fungsi)`);
      return false;
    }
    this.map.set(id, handler);
    return true;
  }

  unregister(id) { return this.map.delete(id); }
  has(id) { return this.map.has(id); }
  list() { return Array.from(this.map.keys()).sort(); }

  // Ganti semua placeholder di text. Gagal/tidak dikenal = dibiarkan apa adanya.
  resolve(text, ctx) {
    return String(text).replace(PATTERN, (all, id, arg) => {
      const h = this.map.get(id);
      if (!h) return all;
      try {
        const v = h(ctx, arg === undefined ? "" : arg.trim());
        return v == null ? all : String(v);
      } catch (err) {
        console.warn(`[Placeholders] "${id}" gagal:`, err);
        return all;
      }
    });
  }
}

export const Placeholders = new PlaceholderRegistry();
