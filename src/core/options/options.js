import { OptionSchema } from "./option-schema.js";

const GUI_KEY = "minehtml.guiScale";
const FOV_KEY = "minehtml.fov";
const VIDEO_KEY = "minehtml.video";
const CONTROLS_KEY = "minehtml.controls";
const FOV_MIN = 30, FOV_MAX = 110;   // sama dengan skema option.json
const isLeaf = node => typeof node.check === "function";
const clean = (node, v, fb) => { const c = node.check(v); return c === undefined ? fb : c; };

export class Options {
  static sink = null;        // fungsi(options): menulis options.json di folder game (dipasang OptionsStore.attach)
  static fromFolder = false; // true bila options.json sudah ada di folder game sebelum sesi ini (pengaturan pemain)

  // Setelah tiap simpanan: teruskan ke options.json
  static persist(options) {
    if (Options.sink) Options.sink(options);
  }

  // Skema + data mentah -> objek valid penuh (kolom asing diabaikan)
  static sanitize(raw, schema = OptionSchema, path = "") {
    const src = raw !== null && typeof raw === "object" ? raw : {};
    const out = {};
    for (const key of Object.keys(schema)) {
      const node = schema[key];
      if (!isLeaf(node)) {
        out[key] = this.sanitize(src[key], node, path + key + ".");
        continue;
      }
      const v = node.check(src[key]);
      if (v === undefined && src[key] !== undefined) {
        console.warn(`[Options] "${path}${key}" tidak valid, memakai default:`, node.def);
      }
      out[key] = v === undefined ? node.def : v;
    }
    return out;
  }

  static defaults() {
    return this.sanitize({});
  }

  // Skala GUI tunggal untuk semua screen. Diganti dari Debug Options; disimpan di localStorage dan menimpa option.json.
  static setGuiScale(options, n) {
    options.guiScale = Math.max(0, Math.min(8, Math.round(n) || 0));
    try { localStorage.setItem(GUI_KEY, String(options.guiScale)); } catch (err) { /* hanya berlaku sesi ini */ }
    this.persist(options);
  }

  // FOV dasar (30-110). Diganti dari layar Options; disimpan di localStorage dan menimpa option.json.
  static setFov(options, deg) {
    options.fov = Math.max(FOV_MIN, Math.min(FOV_MAX, Math.round(deg) || FOV_MIN));
    try { localStorage.setItem(FOV_KEY, String(options.fov)); } catch (err) { /* hanya berlaku sesi ini */ }
    this.persist(options);
  }

  // Pengaturan Video Settings yang bisa diubah (FPS maks, radius cuaca, awan, partikel, bayangan). Satu JSON di localStorage.
  static saveVideo(options) {
    try {
      localStorage.setItem(VIDEO_KEY, JSON.stringify({ maxFps: options.maxFps, weatherRadius: options.weatherRadius, video: options.video }));
    } catch (err) { /* hanya berlaku sesi ini */ }
    this.persist(options);
  }

  // Pengaturan layar Controls (sensitivitas, touch circle, crosshair, view bobbing, tombol HUD). Satu JSON di localStorage.
  static saveControls(options) {
    try {
      localStorage.setItem(CONTROLS_KEY, JSON.stringify({ cameraSensitivity: options.cameraSensitivity, touchCircle: options.touchCircle.enabled, controls: options.controls }));
    } catch (err) { /* hanya berlaku sesi ini */ }
    this.persist(options);
  }

  // true bila pemain sudah pernah menyimpan Video Settings (maka profil GPU tidak menimpa pilihannya)
  static hasSavedVideo() {
    if (Options.fromFolder) return true;
    try { return localStorage.getItem(VIDEO_KEY) !== null; } catch (err) { return false; }
  }

  static applySaved(options) {
    try {
      const raw = JSON.parse(localStorage.getItem(VIDEO_KEY) || "null");
      if (raw && typeof raw === "object") {
        const pick = (node, v, fb) => { const c = node.check(v); return c === undefined ? fb : c; };
        options.maxFps = pick(OptionSchema.maxFps, raw.maxFps, options.maxFps);
        options.weatherRadius = Math.round(pick(OptionSchema.weatherRadius, raw.weatherRadius, options.weatherRadius));
        const v = raw.video && typeof raw.video === "object" ? raw.video : {};
        for (const key of Object.keys(OptionSchema.video)) options.video[key] = pick(OptionSchema.video[key], v[key], options.video[key]);
      }
    } catch (err) { /* abaikan */ }
    try {
      const raw = JSON.parse(localStorage.getItem(CONTROLS_KEY) || "null");
      if (raw && typeof raw === "object") {
        options.cameraSensitivity = clean(OptionSchema.cameraSensitivity, raw.cameraSensitivity, options.cameraSensitivity);
        options.touchCircle.enabled = clean(OptionSchema.touchCircle.enabled, raw.touchCircle, options.touchCircle.enabled);
        const c = raw.controls && typeof raw.controls === "object" ? raw.controls : {};
        for (const key of Object.keys(OptionSchema.controls)) options.controls[key] = clean(OptionSchema.controls[key], c[key], options.controls[key]);
      }
    } catch (err) { /* abaikan */ }
    try {
      const f = localStorage.getItem(FOV_KEY);
      if (f !== null && Number.isFinite(+f)) options.fov = Math.max(FOV_MIN, Math.min(FOV_MAX, Math.round(+f)));
    } catch (err) { /* abaikan */ }
    try {
      const v = localStorage.getItem(GUI_KEY);
      if (v !== null && Number.isFinite(+v)) options.guiScale = Math.max(0, Math.min(8, Math.round(+v)));
    } catch (err) { /* abaikan */ }
    return options;
  }

  // Tidak pernah melempar error: gagal fetch/parse = default.
  // store (OptionsStore): options.json di folder game dipakai bila ada; bila belum ada, option.json bawaan + simpanan lama
  // (localStorage) dimigrasikan lalu ditulis ke folder game, jadi mulai sesi berikutnya pemain bisa mengeditnya langsung.
  static async load(url = "option.json", store = null) {
    if (store) {
      const saved = await store.read();
      if (saved && typeof saved === "object") {
        this.fromFolder = true;
        return this.sanitize(saved);
      }
      const base = await this.load(url);
      store.write(base);   // fromFolder tetap false: sesi pertama masih memakai profil GPU (lihat createContext)
      return base;
    }
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return this.applySaved(this.sanitize(await res.json()));
    } catch (err) {
      console.warn("[Options] option.json gagal dimuat, memakai default:", err);
      return this.applySaved(this.defaults());
    }
  }
}
