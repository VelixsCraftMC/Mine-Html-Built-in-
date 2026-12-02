import { modsOf } from "../../features/keybinds/combo.js";

// Menjalankan aksi dari ctx.keybinds untuk tombol keyboard dan mouse. Aksi "hold" dilacak per kode tombol, jadi melepas tombol selalu
// melepas aksi yang dimulainya walau modifier sudah berubah (mis. lepas Shift sebelum W). input.held = id aksi hold yang aktif.
export class BindDispatch {
  constructor(input, binds) {
    this.input = input;
    this.binds = binds;
    this.active = new Map();   // kode tombol -> aksi hold
  }

  // true bila tombol ini milik sebuah aksi dan ditangani (event layak preventDefault)
  down(code, e) {
    const inp = this.input, a = this.binds.find(code, modsOf(e, code));
    if (!a || (inp.typing() && !a.typing) || (!a.any && !inp.playing)) return false;   // typing: aksi global (F3) tetap jalan saat mengetik
    e.preventDefault();
    if (a.off && a.off(inp.ctx)) return true;   // dinonaktifkan di Controls (mis. F5): tombol ditelan supaya peramban tidak memuat ulang / membuka bantuan
    if (e.repeat) return true;
    if (a.hold) {
      if (this.active.has(code)) return true;
      this.active.set(code, a);
      inp.held.add(a.id);
    }
    a.down(inp.ctx, inp, e);
    return true;
  }

  up(code) {
    const a = this.active.get(code), inp = this.input;
    if (!a) return;
    this.active.delete(code);
    for (const other of this.active.values()) if (other === a) return;   // masih ditahan lewat tombol lain (mis. Shift kiri + kanan)
    inp.held.delete(a.id);
    if (a.up) a.up(inp.ctx, inp);
  }

  releaseAll() {
    const inp = this.input, list = new Set(this.active.values());
    this.active.clear();
    inp.held.clear();
    for (const a of list) if (a.up) a.up(inp.ctx, inp);
  }
}
