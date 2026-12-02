// Penambal metode (setara mixin Fabric untuk JS): mengganti target[nama] dengan pembungkus.
//   patch(target, "update", (orig, self, ...args) => { ...; return orig(...args); })
//   orig(...args) memanggil metode asli dengan this yang sama; orig() tanpa argumen memakai argumen panggilan asli.
// Mengembalikan fungsi pemulih; dipulihkan hanya bila belum ditambal lagi oleh pihak lain (urutan tumpukan terjaga).
// Target bisa instance (ctx.camera) atau prototipe (Camera.prototype untuk semua instance).
export function patch(target, name, wrapper) {
  if (!target || typeof target[name] !== "function") throw new Error(`[Cargo] metode tidak ditemukan: ${name}`);
  if (typeof wrapper !== "function") throw new Error("[Cargo] pembungkus wajib fungsi");
  const own = Object.prototype.hasOwnProperty.call(target, name), orig = target[name];
  const fn = function (...args) {
    return wrapper((...a) => orig.apply(this, a.length ? a : args), this, ...args);
  };
  target[name] = fn;
  return () => {
    if (target[name] !== fn) return false;
    if (own) target[name] = orig; else delete target[name];
    return true;
  };
}
