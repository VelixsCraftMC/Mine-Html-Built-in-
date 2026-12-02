// Daftar berurutan berkunci id. Dipakai screen, layer dunia, dan kontrol HUD:
// menambah fitur = register(definisi), tanpa menyentuh kode pemakainya.
export class Registry {
  // validate(def) -> pesan error (string) atau null bila definisi valid
  constructor(kind, validate = null) {
    this.kind = kind;
    this.validate = validate;
    this.items = new Map();
    this.sorted = null;
  }

  // Mengembalikan true bila diterima. Definisi buruk ditolak dengan peringatan (tidak melempar error),
  // jadi satu mod yang rusak tidak mematikan game. Id yang sama menimpa definisi lama (override mod).
  register(def) {
    let err = null;
    if (!def || typeof def.id !== "string" || def.id === "") err = "id wajib berupa string";
    else if (this.validate) err = this.validate(def);
    if (err) {
      console.warn(`[${this.kind}] definisi ditolak: ${err}`, def);
      return false;
    }
    if (this.items.has(def.id)) console.warn(`[${this.kind}] "${def.id}" menimpa definisi lama`);
    this.items.set(def.id, def);
    this.sorted = null;
    return true;
  }

  registerAll(defs) {
    let ok = true;
    for (let i = 0; i < defs.length; i++) ok = this.register(defs[i]) && ok;
    return ok;
  }

  unregister(id) {
    const had = this.items.delete(id);
    if (had) this.sorted = null;
    return had;
  }

  has(id) { return this.items.has(id); }
  get(id) { return this.items.get(id); }

  // Urut menurut def.order (kecil dulu, default 0); order sama = urutan pendaftaran.
  // Array di-cache: pemakai tidak boleh mengubahnya.
  list() {
    if (!this.sorted) {
      this.sorted = Array.from(this.items.values());
      this.sorted.sort((a, b) => (a.order || 0) - (b.order || 0));
    }
    return this.sorted;
  }
}
