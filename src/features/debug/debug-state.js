import { ENTRIES, MODES, PROFILES, matchProfile } from "./debug-entries.js";

const KEY = "minehtml.debug.v1";   // penyimpanan pengaturan Debug Options (localStorage; gagal = abaikan)
const SAVE_DELAY = 400;             // ms: tunda penyimpanan agar klik beruntun tidak menulis localStorage tiap klik
export const HOLD_MS = 500;         // tahan F3 selama ini = buka layar Debug Options (Minecraft Java 26.x)

// Status layar F3 (debug). Dibaca kontrol HUD "debug" dan layar Debug Options.
//   visible  F3 dinyalakan (entri "In Overlay" tampil)   modes  { id: "off" | "overlay" | "always" }
//   version  naik tiap ada perubahan (overlay menyegarkan teks)
// F3 pendek = nyala/mati; F3 ditahan = layar Debug Options (pressF3 / releaseF3, dipakai tombol HUD dan keyboard).
export class DebugState {
  constructor() {
    this.visible = false;
    this.version = 0;
    this.modes = Object.assign({}, PROFILES.default);
    this.timer = null;
    this.held = false;
    this.saveTimer = null;   // simpan ke localStorage ditunda (klik beruntun = satu kali tulis)
    this.load();
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => this.flush());
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") this.flush(); });
    }
  }

  set(v) {
    v = !!v;
    if (v !== this.visible) { this.visible = v; this.version++; }
    return this.visible;
  }

  toggle() { return this.set(!this.visible); }

  mode(id) { return this.modes[id] || "off"; }

  setMode(id, mode) {
    if (!MODES.includes(mode) || this.mode(id) === mode) return;
    this.modes[id] = mode;
    this.changed();
  }

  // Entri id sedang ditampilkan? (Always = selalu; In Overlay = hanya saat F3 menyala)
  shows(id) {
    const m = this.mode(id);
    return m === "always" || (m === "overlay" && this.visible);
  }

  get active() {
    if (this.visible) return true;
    for (let i = 0; i < ENTRIES.length; i++) if (this.mode(ENTRIES[i].id) === "always") return true;
    return false;
  }

  applyProfile(name) {
    if (!PROFILES[name]) return;
    this.modes = Object.assign({}, PROFILES[name]);
    this.changed();
  }

  profile() { return matchProfile(this.modes); }

  // ---- tahan F3 ----
  pressF3(ctx) {
    if (this.held || (ctx.screens && ctx.screens.has("debug-options"))) return;
    this.held = true;
    this.timer = setTimeout(() => { this.timer = null; this.openOptions(ctx); }, HOLD_MS);
  }

  releaseF3() {
    if (!this.held) return;
    this.held = false;
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; this.toggle(); }   // dilepas sebelum waktunya = F3 biasa
  }

  cancelHold() {
    this.held = false;
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
  }

  openOptions(ctx) {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    const s = ctx.screens;
    if (!s || s.has("debug-options") || s.has("death")) return;
    s.push("debug-options");
    if (ctx.desktop && ctx.desktop.locked) document.exitPointerLock();
  }

  changed() {
    this.version++;
    if (this.saveTimer === null) this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY);   // localStorage sinkron & mahal: jangan tiap klik
  }

  // Tulis sekarang bila ada perubahan yang tertunda
  flush() {
    if (this.saveTimer === null) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.save();
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ modes: this.modes }));
    } catch (err) { /* penyimpanan tidak tersedia: pengaturan hanya berlaku sesi ini */ }
  }

  load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!d || typeof d !== "object") return;
      if (d.modes && typeof d.modes === "object") {
        for (const e of ENTRIES) if (MODES.includes(d.modes[e.id])) this.modes[e.id] = d.modes[e.id];
      }
    } catch (err) { /* data rusak: pakai default */ }
  }
}
