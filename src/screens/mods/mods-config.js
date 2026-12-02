// Opsi Mod Menu lengkap (screen "Mod Menu Options"; nama dan nilai mengikuti lang Mod Menu: option.modmenu.*). Disimpan di localStorage.
// Nilai = indeks ke labels (0/1 untuk opsi dua nilai, jadi get() bisa dipakai sebagai boolean). enabled:false = belum berlaku di MineHTML
// (tombol tampil abu-abu); nilainya tetap tersimpan supaya nanti langsung dipakai.
const KEY = "minehtml.modmenu";
const SHOWN = ["Shown", "Hidden"], COUNT = ["Not Counted", "Counted"], LOC = ["Not Localized", "Localized"];

export const MM_OPTIONS = Object.freeze([
  { group: "List", key: "sortDesc", label: "Sort", labels: ["A-Z", "Z-A"], def: 0, tip: "Order of the mod list." },
  { group: "List", key: "hideLibraries", label: "Libraries", labels: SHOWN, def: 0, tip: "Show or hide libraries (mods marked Library) in the list." },
  { group: "List", key: "compactList", label: "List", labels: ["Standard", "Compact"], def: 0, tip: "Compact: smaller rows without descriptions." },
  { group: "List", key: "hideBadges", label: "Mod Badges", labels: SHOWN, def: 0, tip: "Badges such as Client, Library and Minecraft next to the name." },
  { group: "List", key: "translateNames", label: "Names", labels: LOC, def: 1, enabled: false, tip: "Not available: MineHTML has no language files for mod names." },
  { group: "List", key: "translateDescriptions", label: "Descriptions", labels: LOC, def: 1, enabled: false, tip: "Not available: MineHTML has no language files for mod descriptions." },
  { group: "Details", key: "hideConfigButtons", label: "Config Buttons", labels: SHOWN, def: 0, tip: "The gear button that opens a mod's settings screen." },
  { group: "Details", key: "hideModLinks", label: "Mod Links", labels: SHOWN, def: 0, tip: "Website and Issues buttons, and the Links list." },
  { group: "Details", key: "hideModCredits", label: "Mod Credits", labels: SHOWN, def: 0, tip: "The Credits section of the mod details." },
  { group: "Details", key: "hideModLicense", label: "Mod License", labels: SHOWN, def: 0, tip: "The License section of the mod details." },
  { group: "Counting", key: "countChildren", label: "Children", labels: COUNT, def: 0, tip: "Count child mods in the totals." },
  { group: "Counting", key: "countLibraries", label: "Libraries", labels: COUNT, def: 1, tip: "Count libraries in the totals." },
  { group: "Counting", key: "countHiddenMods", label: "Hidden Mods", labels: COUNT, def: 1, enabled: false, tip: "Not available: MineHTML has no hidden mods." },
  { group: "Counting", key: "modCountLocation", label: "Mod Count", labels: ["Title Corner", "Mods Button", "Both", "Neither"], def: 0, tip: "Where the mod count is shown. Mods Button = on the Mods button of the Game Menu. There is no title screen yet." },
  { group: "Other", key: "easterEggs", label: "Easter Eggs", labels: ["Disabled", "Enabled"], def: 1, tip: "Secret messages for special mod counts." },
  { group: "Other", key: "modsButtonStyle", label: "Mods Button", labels: ["Below Realms", "Replace Realms", "Adjacent", "Icon"], def: 0, enabled: false, tip: "Not available: the Game Menu has a single fixed Mods button." },
  { group: "Other", key: "randomJavaColors", label: "Java Color", labels: ["Always Red", "Vendor"], def: 0, enabled: false, tip: "Not available: there is no Java mod in MineHTML." },
  { group: "Other", key: "updateChecker", label: "Update Checker", labels: ["Disabled", "Enabled"], def: 1, enabled: false, tip: "Not available: mods are not downloaded from the internet." },
  { group: "Other", key: "buttonUpdateBadge", label: "Update Indicator", labels: ["Hidden", "Shown"], def: 1, enabled: false, tip: "Not available: there is no update checker." }
]);

const BY_KEY = new Map(MM_OPTIONS.map(o => [o.key, o]));

class Config {
  constructor() {
    this.v = {};
    for (const o of MM_OPTIONS) this.v[o.key] = o.def;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
      for (const o of MM_OPTIONS) {
        const x = typeof raw[o.key] === "boolean" ? +raw[o.key] : raw[o.key];
        if (Number.isInteger(x) && x >= 0 && x < o.labels.length) this.v[o.key] = x;
      }
    } catch (err) { /* bawaan */ }
  }

  get(key) { return this.v[key]; }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch (err) { /* hanya berlaku sesi ini */ } }

  set(key, val) {
    const o = BY_KEY.get(key), n = +val;
    if (!o || !Number.isInteger(n) || n < 0 || n >= o.labels.length) return;
    this.v[key] = n;
    this.save();
  }

  // Nilai berikutnya (berputar)
  toggle(key) { const o = BY_KEY.get(key); if (o) this.set(key, (this.v[key] + 1) % o.labels.length); }

  reset() { for (const o of MM_OPTIONS) this.v[o.key] = o.def; this.save(); }

  // "Sort: A-Z"
  text(opt) { return `${opt.label}: ${opt.labels[this.v[opt.key]]}`; }
}

export const ModMenuConfig = new Config();
