import { Viewport } from "../platform/viewport.js";

// Mengelola tumpukan screen. open() mengganti semuanya, push() menumpuk (overlay), pop() kembali.
// Screen dibuat saat dibuka dan dibuang saat ditutup, jadi screen yang tidak tampil tidak memakan memori.
const raf = fn => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : setTimeout(fn, 16));
const idle = fn => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 150));

export class ScreenManager {
  constructor(ctx, registry) {
    this.ctx = ctx;
    this.registry = registry;
    this.stack = [];       // [{ def, screen }]
    this.paused = false;   // true bila ada screen di tumpukan dengan def.pausesGame
    this.ver = 0;          // naik tiap tumpukan berubah: aksi yang menunggu modul screen malas dibatalkan bila tumpukan sudah berubah
    this.frame = 0;
    this.rz = 0;           // id rAF resize yang tertunda
    // resize / orientationchange / perubahan dpr sering datang beruntun: ditata ulang SEKALI per frame, bukan tiap event
    this.onResize = () => {
      if (this.rz) return;
      this.rz = raf(() => { this.rz = 0; if (this.registry) this.resize(); });
    };
    window.addEventListener("resize", this.onResize, { passive: true });
    window.addEventListener("orientationchange", this.onResize, { passive: true });
  }

  get top() {
    return this.stack.length ? this.stack[this.stack.length - 1].screen : null;
  }

  get pausesGame() {
    return this.paused;
  }

  get(id) {
    for (let i = 0; i < this.stack.length; i++) if (this.stack[i].screen.id === id) return this.stack[i].screen;
    return null;
  }

  has(id) {
    return this.get(id) !== null;
  }

  // Screen malas (def.load, lihat screens/index.js): modulnya diimpor saat pertama dibutuhkan. true = belum siap, `run` dijalankan
  // sesudah termuat (kecuali tumpukan sudah berubah di antaranya); layar lama tetap tampil selama memuat, tidak ada layar kosong.
  defer(id, run) {
    const def = this.registry.get(id);
    if (!def || !def.load || def.ready) return false;
    const v = this.ver;
    this.loadDef(def).then(() => { if (this.registry && this.ver === v) run(); }, () => {});
    return true;
  }

  loadDef(def) {
    if (def.ready) return Promise.resolve();
    if (!def.loading) {
      def.loading = def.load().then(() => { def.ready = true; }, err => {
        def.loading = null;   // boleh dicoba lagi
        console.error(`[Screens] gagal memuat modul "${def.id}":`, err);
        throw err;
      });
    }
    return def.loading;
  }

  // Memuat modul semua screen malas satu per satu saat CPU senggang, supaya membuka menu nanti langsung (sinkron)
  preload() {
    const q = this.registry.list().filter(d => d.load && !d.ready);
    const step = () => {
      const d = q.shift();
      if (!d || !this.registry) return;
      this.loadDef(d).then(() => idle(step), () => idle(step));
    };
    idle(step);
  }

  // Tutup semua screen lalu buka satu screen baru
  open(id, params) {
    if (this.defer(id, () => this.open(id, params))) return null;
    this.closeAll();
    return this.push(id, params);
  }

  // Tumpuk screen di atas yang sekarang. Mengembalikan instance, atau null bila gagal dibuat.
  // Screen dengan id yang sudah terbuka tidak dibuat dua kali (anti layar ganda).
  push(id, params) {
    const open = this.get(id);
    if (open) return open;
    const def = this.registry.get(id);
    if (!def) {
      console.warn(`[Screens] screen tidak dikenal: "${id}"`);
      return null;
    }
    if (this.defer(id, () => this.push(id, params))) return null;
    let screen;
    try {
      screen = def.create(this.ctx, params);
    } catch (err) {
      console.error(`[Screens] gagal membuat "${id}":`, err);
      return null;
    }
    screen.id = id;
    screen.root.style.zIndex = String(100 + this.stack.length * 10);
    document.body.appendChild(screen.root);
    this.stack.push({ def, screen, acc: 0 });
    this.ver++;
    this.refresh();
    screen.onShow(params);
    screen.onResize(Viewport.width(), Viewport.height());
    return screen;
  }

  // Buang screen paling atas
  pop() {
    const entry = this.stack.pop();
    if (!entry) return false;
    this.ver++;
    this.teardown(entry);
    this.refresh();
    return true;
  }

  // Ganti screen paling atas
  replace(id, params) {
    if (this.defer(id, () => this.replace(id, params))) return null;
    this.pop();
    return this.push(id, params);
  }

  // Tombol kembali / Esc: screen teratas pindah ke induknya. Tujuan = screen.backId atau `back` di daftar screens/index.js:
  // id = replace ke screen itu, "close" = tutup saja. false bila screen teratas tidak punya tujuan (HUD, chat, death).
  back() {
    const e = this.stack[this.stack.length - 1], to = e && (e.screen.backId || e.def.back);
    if (!to) return false;
    if (to === "close") this.close(e.screen.id); else this.replace(to);
    return true;
  }

  // Tutup satu screen berdasarkan id (di posisi mana pun dalam tumpukan)
  close(id) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i].screen.id !== id) continue;
      const entry = this.stack.splice(i, 1)[0];
      this.ver++;
      this.teardown(entry);
      this.refresh();
      return true;
    }
    return false;
  }

  closeAll() {
    this.ver++;
    while (this.stack.length) this.teardown(this.stack.pop());
    this.refresh();
  }

  // Screen di bawah yang tertutup menu jeda (dunia berhenti, tidak ada yang berubah) cukup diperbarui tiap 4 frame; dt-nya dikumpulkan
  update(dtMs) {
    const st = this.stack, n = st.length, cold = this.paused && (++this.frame & 3) !== 0;
    for (let i = 0; i < n; i++) {
      const e = st[i];
      if (cold && i < n - 1) { e.acc += dtMs; continue; }
      const dt = dtMs + e.acc;
      e.acc = 0;
      e.screen.update(dt);
    }
  }

  resize() {
    const w = Viewport.width(), h = Viewport.height(), st = this.stack;
    for (let i = 0; i < st.length; i++) st[i].screen.onResize(w, h);
  }

  refresh() {
    let p = false;
    for (let i = 0; i < this.stack.length; i++) if (this.stack[i].def.pausesGame) p = true;
    this.paused = p;
  }

  teardown(entry) {
    try {
      entry.screen.onHide();
    } catch (err) {
      console.error(`[Screens] onHide "${entry.screen.id}" gagal:`, err);
    }
    entry.screen.dispose();
  }

  dispose() {
    this.closeAll();
    if (this.rz && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.rz);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onResize);
    this.onResize = null;
    this.ctx = null;
    this.registry = null;
  }
}
