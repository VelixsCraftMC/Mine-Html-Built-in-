const EMPTY_PASS = "scene";

// Dunia permainan: wadah layer berurutan + penyedia tanah. Semua isi dunia (langit, pemain, nanti
// terrain/blok/entitas) adalah layer, jadi menambah hal baru = menambah satu layer, bukan mengedit World.
export class World {
  constructor(ctx) {
    this.ctx = ctx;
    this.gl = ctx.glContext.getGL();
    this.entries = [];     // [{ id, order, pass, layer }] terurut menurut order
    this.updaters = [];    // layer dengan update()
    this.background = [];  // layer dengan render() pass background
    this.scene = [];       // layer dengan render() pass scene
    this.grounds = [];     // [{ id, fn }] penyedia tinggi tanah
    this.getGround = this.getGround.bind(this); // aman diberikan ke fisika tanpa closure baru
    this.collider = null;  // tabrakan blok (move/supported/hitDown) milik layer blok; null = hanya tanah
    this.getCollider = this.getCollider.bind(this);
    this.addGround("flat", () => 0); // tanah datar y=0 bawaan; hapus/ganti saat terrain sungguhan ada
  }

  // Membuat semua layer dari registry (urut menurut order)
  build(registry) {
    const defs = registry.list();
    for (let i = 0; i < defs.length; i++) this.add(defs[i]);
    return this;
  }

  // Membuat layer dari definisi. Layer yang gagal dibuat dilewati (dunia tetap jalan).
  add(def) {
    let layer;
    try {
      layer = def.create(this.ctx);
    } catch (err) {
      console.error(`[World] layer "${def.id}" gagal dibuat:`, err);
      return null;
    }
    return this.insert(def.id, layer, def);
  }

  // Memasang layer yang sudah jadi (mis. dari mod). Id sama = layer lama dibuang dulu.
  insert(id, layer, opt = {}) {
    this.remove(id);
    let pass = opt.pass || EMPTY_PASS;
    if (pass !== "background" && pass !== "scene") {
      console.warn(`[World] pass "${pass}" tidak dikenal, memakai scene`);
      pass = EMPTY_PASS;
    }
    this.entries.push({ id, order: opt.order || 0, pass, layer });
    this.entries.sort((a, b) => a.order - b.order);
    this.rebuild();
    return layer;
  }

  get(id) {
    for (let i = 0; i < this.entries.length; i++) if (this.entries[i].id === id) return this.entries[i].layer;
    return null;
  }

  remove(id) {
    for (let i = 0; i < this.entries.length; i++) {
      if (this.entries[i].id !== id) continue;
      const layer = this.entries[i].layer;
      this.entries.splice(i, 1);
      this.rebuild();
      if (layer && layer.dispose) layer.dispose();
      return true;
    }
    return false;
  }

  rebuild() {
    this.updaters.length = 0;
    this.background.length = 0;
    this.scene.length = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i], l = e.layer;
      if (!l) continue;
      if (typeof l.update === "function") this.updaters.push(l);
      if (typeof l.render === "function") (e.pass === "background" ? this.background : this.scene).push(l);
    }
  }

  // Penyedia tanah: fn(x, y, z) -> tinggi permukaan tempat berpijak. Banyak penyedia = diambil yang tertinggi.
  // Tanpa penyedia sama sekali = jurang tanpa dasar.
  addGround(id, fn) {
    this.removeGround(id);
    this.grounds.push({ id, fn });
  }

  removeGround(id) {
    for (let i = 0; i < this.grounds.length; i++) {
      if (this.grounds[i].id === id) { this.grounds.splice(i, 1); return true; }
    }
    return false;
  }

  getGround(x, y, z) {
    let g = -Infinity;
    for (let i = 0; i < this.grounds.length; i++) {
      const v = this.grounds[i].fn(x, y, z);
      if (v > g) g = v;
    }
    return g;
  }

  // Pemasang tabrakan (mis. layer blok). Fisika pemain memakainya bila ada.
  setCollider(c) {
    this.collider = c;
  }

  getCollider() {
    return this.collider;
  }

  update(dtMs) {
    const u = this.updaters;
    for (let i = 0; i < u.length; i++) u[i].update(dtMs, this.ctx);
  }

  render(camera) {
    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);   // pass background tidak menulis depth, jadi depth tetap bersih dari clear di atas (clear kedua dihapus)
    const bg = this.background;
    for (let i = 0; i < bg.length; i++) bg[i].render(camera);
    gl.enable(gl.DEPTH_TEST);
    const sc = this.scene;
    for (let i = 0; i < sc.length; i++) sc[i].render(camera);
  }

  dispose() {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const l = this.entries[i].layer;
      if (l && l.dispose) l.dispose();
    }
    this.entries.length = 0;
    this.rebuild();
    this.grounds.length = 0;
    this.collider = null;
    this.ctx = null;
    this.gl = null;
  }
}
