import { loadCanvas } from "./skin-image.js";

const KEY = "minehtml.skin";           // JSON kecil: { name, slim, capeMode }
const KEY_SKIN = "minehtml.skin.img";   // skin unggahan (data URL PNG)
const KEY_CAPE = "minehtml.skin.cape";  // jubah unggahan (data URL PNG)

export const NAME_MAX = 16;
// Bagian skin yang bisa dinyalakan/dimatikan (layar Skin Customisation). Semua aktif secara bawaan.
export const PART_KEYS = Object.freeze(["cape", "jacket", "leftSleeve", "rightSleeve", "leftPants", "rightPants", "hat"]);
const cleanName = v => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim() : "");

// Profil tampilan pemain: nama, tipe lengan (wide/slim), skin, dan jubah. Disimpan di localStorage dan dibaca ulang saat game dibuka.
//   capeMode: "default" (jubah dari option.json, bila ada) | "none" | "custom" (unggahan)
// Yang membutuhkan perubahan (model pemain, nametag, inventory) cukup memanggil onChange(fn); fn(profile, jenis) mengembalikan
// fungsi pelepas lewat unsub. option.playerName ikut diperbarui, jadi chat, perintah, dan pesan mati otomatis memakai nama baru.
export class SkinProfile {
  constructor(options) {
    this.options = options;
    this.name = options.playerName;
    this.slim = false;
    this.capeMode = "default";
    this.parts = {};           // { cape, jacket, leftSleeve, ... }: true = tampil
    for (const k of PART_KEYS) this.parts[k] = true;
    this.mainHand = "right";   // "right" (bawaan) | "left"
    this.skinCanvas = null;    // skin unggahan (null = skin bawaan option.json)
    this.capeCanvas = null;    // jubah unggahan
    this.defaultSkin = null;   // kanvas skin/jubah bawaan, dimuat sekali (dipakai pratinjau)
    this.defaultCape = null;
    this.listeners = new Set();
    this.disposed = false;
    this.load();
    loadCanvas(options.skinPath).then(cv => { this.defaultSkin = cv; this.emit("defaults"); });
    loadCanvas(options.capePath).then(cv => { this.defaultCape = cv; this.emit("defaults"); });
  }

  load() {
    let meta = null;
    try { meta = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (err) { meta = null; }
    if (meta && typeof meta === "object") {
      const n = cleanName(meta.name);
      if (n.length >= 1 && n.length <= NAME_MAX) this.name = n;
      this.slim = meta.slim === true;
      if (meta.parts && typeof meta.parts === "object") for (const k of PART_KEYS) this.parts[k] = meta.parts[k] !== false;
      if (meta.mainHand === "left") this.mainHand = "left";
      if (meta.capeMode === "none" || meta.capeMode === "custom") this.capeMode = meta.capeMode;
    }
    this.options.playerName = this.name;
    let skinUrl = null, capeUrl = null;
    try { skinUrl = localStorage.getItem(KEY_SKIN); capeUrl = localStorage.getItem(KEY_CAPE); } catch (err) { /* abaikan */ }
    if (skinUrl) loadCanvas(skinUrl).then(cv => { if (cv && !this.skinCanvas) { this.skinCanvas = cv; this.emit("skin"); } });
    if (capeUrl) loadCanvas(capeUrl).then(cv => { if (cv && !this.capeCanvas) { this.capeCanvas = cv; this.emit("cape"); } });
    else if (this.capeMode === "custom") this.capeMode = "default";
  }

  // Skin/jubah yang sedang berlaku (kanvas), atau null bila belum siap / tidak ada
  get skinSource() { return this.skinCanvas || this.defaultSkin; }
  get capeSource() {
    if (this.capeMode === "none" || !this.parts.cape) return null;
    if (this.capeMode === "custom" && this.capeCanvas) return this.capeCanvas;
    return this.defaultCape;
  }
  // Apakah jubah tampil (mode "none" = mati; "default" tanpa capePath di option.json = tidak ada jubah)
  get capeOn() {
    if (this.capeMode === "none") return false;
    if (this.capeMode === "custom") return !!this.capeCanvas;
    return !!this.options.capePath;
  }

  // Jubah benar-benar tampil: ada jubah (capeOn) DAN opsi "Cape" di Skin Customisation menyala
  get capeVisible() { return this.capeOn && this.parts.cape; }
  get mainLeft() { return this.mainHand === "left"; }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(kind) {
    if (this.disposed) return;
    for (const fn of Array.from(this.listeners)) {
      try { fn(this, kind); } catch (err) { console.error("[SkinProfile] listener gagal:", err); }
    }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify({ name: this.name, slim: this.slim, capeMode: this.capeMode, parts: this.parts, mainHand: this.mainHand })); } catch (err) { /* hanya berlaku sesi ini */ }
  }

  saveImage(key, cv) {
    try {
      if (cv) localStorage.setItem(key, cv.toDataURL("image/png"));
      else localStorage.removeItem(key);
    } catch (err) { console.warn("[SkinProfile] gambar tidak tersimpan (penyimpanan penuh?):", err); }
  }

  // Mengembalikan true bila nama valid (1-16 karakter) dan dipakai
  setName(raw) {
    const n = cleanName(raw);
    if (n.length < 1 || n.length > NAME_MAX) return false;
    if (n === this.name) return true;
    this.name = n;
    this.options.playerName = n;
    this.save();
    this.emit("name");
    return true;
  }

  setPart(key, v) {
    if (!PART_KEYS.includes(key)) return;
    v = !!v;
    if (this.parts[key] === v) return;
    this.parts[key] = v;
    this.save();
    this.emit("parts");
  }

  setMainHand(h) {
    h = h === "left" ? "left" : "right";
    if (h === this.mainHand) return;
    this.mainHand = h;
    this.save();
    this.emit("hand");
  }

  setSlim(v) {
    v = !!v;
    if (v === this.slim) return;
    this.slim = v;
    this.save();
    this.emit("model");
  }

  setSkin(cv) {
    this.skinCanvas = cv || null;
    this.saveImage(KEY_SKIN, this.skinCanvas);
    this.emit("skin");
  }

  setCapeMode(mode) {
    if (mode === "custom" && !this.capeCanvas) mode = "default";
    if (mode !== "default" && mode !== "none" && mode !== "custom") return;
    if (mode === this.capeMode) return;
    this.capeMode = mode;
    this.save();
    this.emit("cape");
  }

  setCape(cv) {
    this.capeCanvas = cv;
    this.capeMode = "custom";
    this.saveImage(KEY_CAPE, cv);
    this.save();
    this.emit("cape");
  }

  dispose() {
    this.disposed = true;
    this.listeners.clear();
  }
}
