// Manifest mod ".hm" (MineHTML Mod) versi 1. Mod pemain/developer = arsip ZIP berekstensi .hm dengan manifest mf.json (lihat hm-archive.js);
// mod bawaan game memakai objek yang sama dalam berkas JSON. Satu .hm = satu mod native. Kolom manifest:
//   hm            versi format (wajib 1)               id       huruf kecil/angka/-/_ (2-64), unik
//   name, version wajib                                description, authors[], license, icon, links{}, library, environment
//   depends       { "<id mod>": "*" | ">=x.y.z" }      entry    modul ES (relatif terhadap berkas .hm): export default { onLoad(cargo), onUnload?() }
//   configScreen  id screen pengaturan (ikon gear di detail)   badges  ["library" | "client" | "deprecated" | "minecraft" | "modpack"]
//   parent        id mod induk (mod ini jadi "anak": tampil di bawah induk, induk menampilkan lencana jumlah anak)
//   credits       { "Peran": ["nama", ...] } untuk bagian "Credits:" (tanpa ini dipakai authors sebagai "Authors")
//   links         tautan https apa saja: website/issues = tombol di detail, sisanya (sources, discord, ...) = daftar "Links:"
//   icon          jalur gambar (mis. "assets/mods/icons/<id>.png", 64x64 PNG 8-bit terkompresi) atau data: URI
// Tanpa entry = mod deklaratif (hanya tampil di daftar, mis. "minecraft").
// Teks description boleh memakai tag warna Placeholder API: <red>teks</>, <rb>pelangi</>, dan %namespace:nama%.
export const HM_VERSION = 1;
export const BADGES = Object.freeze(["library", "client", "deprecated", "minecraft", "modpack"]);
const ID_RE = /^[a-z][a-z0-9_-]{1,63}$/;
const VER_RE = /^\d+(\.\d+){0,3}([-+][\w.+-]*)?$/;
const LINK_RE = /^https:\/\/\S+$/;
const LINK_KEY_RE = /^[a-z][a-z0-9_]{1,23}$/;

export function compareVersion(a, b) {
  const pa = String(a).split(/[-+]/)[0].split(".").map(Number), pb = String(b).split(/[-+]/)[0].split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

// Rentang dependensi: "*" (apa saja), ">=x.y.z", atau versi persis
export function satisfies(version, range) {
  if (!range || range === "*") return true;
  const m = /^>=\s*(\S+)$/.exec(range);
  return m ? compareVersion(version, m[1]) >= 0 : compareVersion(version, range) === 0;
}

const str = (v, d = "") => (typeof v === "string" ? v : d);

// Teks JSON -> definisi mod ternormalisasi (mod bawaan game berbentuk berkas JSON di assets/mods). Melempar Error berpesan jelas bila tidak valid.
export function parseHm(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (err) { throw new Error("JSON tidak valid: " + err.message); }
  return normalizeManifest(raw, { archive: false });
}

// Objek manifest (mf.json di dalam arsip .hm, atau JSON mod bawaan) -> definisi ternormalisasi.
// archive true: "hm" boleh dihilangkan, entry boleh dihilangkan (bawaan src/main.js), icon = jalur DI DALAM arsip (iconPath).
export function normalizeManifest(raw, { archive = false } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("manifest harus berupa objek");
  if (raw.hm === undefined && archive) raw = Object.assign({}, raw, { hm: HM_VERSION });
  if (raw.hm !== HM_VERSION) throw new Error(`versi format hm harus ${HM_VERSION}`);
  if (!ID_RE.test(str(raw.id))) throw new Error("id tidak valid (huruf kecil/angka/-/_, 2-64 karakter)");
  if (!str(raw.name).trim()) throw new Error("name wajib diisi");
  if (!VER_RE.test(str(raw.version))) throw new Error("version tidak valid");
  const links = {};
  if (raw.links && typeof raw.links === "object") {
    for (const k of Object.keys(raw.links)) if (LINK_KEY_RE.test(k) && LINK_RE.test(str(raw.links[k]))) links[k] = raw.links[k];
  }
  const depends = {};
  if (raw.depends && typeof raw.depends === "object") {
    for (const k of Object.keys(raw.depends)) if (ID_RE.test(k)) depends[k] = str(raw.depends[k], "*");
  }
  const credits = {};
  if (raw.credits && typeof raw.credits === "object" && !Array.isArray(raw.credits)) {
    for (const k of Object.keys(raw.credits)) {
      const names = (Array.isArray(raw.credits[k]) ? raw.credits[k] : []).filter(a => typeof a === "string" && a.trim());
      if (k.trim() && names.length) credits[k.trim()] = names;
    }
  }
  const badges = new Set((Array.isArray(raw.badges) ? raw.badges : []).filter(b => BADGES.includes(b)));
  if (raw.library === true) badges.add("library");
  const icon = str(raw.icon);
  return {
    id: raw.id, name: raw.name.trim(), version: raw.version, description: str(raw.description),
    authors: (Array.isArray(raw.authors) ? raw.authors : []).filter(a => typeof a === "string"),
    license: str(raw.license), icon: archive ? null : icon || null, iconPath: archive ? icon : "", links, depends,
    library: badges.has("library"), environment: raw.environment === "*" ? "*" : "client",
    entry: str(raw.entry) || null, configScreen: str(raw.configScreen) || null,
    order: Number.isFinite(raw.order) ? raw.order : 0, badges: Array.from(badges),
    parent: ID_RE.test(str(raw.parent)) && raw.parent !== raw.id ? raw.parent : "", credits
  };
}
