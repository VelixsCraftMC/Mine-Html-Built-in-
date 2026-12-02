import { ModRegistry } from "../../core/mods/mod-registry.js";
import { parentOf } from "../../core/mods/mod-tree.js";
import { stripTags } from "../../features/placeholders/text-tags.js";
import { ModMenuConfig as C } from "./mods-config.js";

// Kata pencarian tambahan per badge (seperti modmenu.searchTerms.*): mengetik "api" menemukan perpustakaan
const TERMS = { library: "api library", client: "clientside gameside", minecraft: "minecraft vanilla game", deprecated: "deprecated outdated old", modpack: "modpack pack" };
const CONFIGURABLE = "configurations configs configures configurable options";

function haystack(m) {
  const extra = m.badges.map(b => TERMS[b] || b).join(" ") + (m.configScreen ? " " + CONFIGURABLE : "");
  return [m.name, m.id, m.authors.join(" "), stripTags(m.description), extra].join(" ").toLowerCase();
}

const keep = m => !(C.get("hideLibraries") && m.library);

function sorter() {
  const dir = C.get("sortDesc") ? -1 : 1;
  return (a, b) => dir * a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

// Baris daftar: [{ def, depth, kids }]. Tanpa pencarian = mod tingkat atas (anak muncul di bawah induk yang dibuka, depth 1);
// dengan pencarian = semua mod yang cocok, datar. kids = jumlah anak yang tampil (lencana angka di ikon induk).
// counts = { mods, libs } untuk label "Showing ..." (anak dihitung hanya bila opsi Children = Counted).
export function listRows(query, expanded) {
  const terms = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean), all = ModRegistry.list(), cmp = sorter();
  const byParent = new Map(), top = [];
  for (const m of all) {
    const p = parentOf(m);
    if (!p) top.push(m);
    else if (keep(m)) byParent.set(p.id, (byParent.get(p.id) || []).concat(m));
  }
  const kids = m => (byParent.get(m.id) || []).length;
  const rows = [];
  let counted;
  if (terms.length) {
    counted = all.filter(m => keep(m) && terms.every(t => haystack(m).includes(t))).sort(cmp);
    for (const def of counted) rows.push({ def, depth: 0, kids: kids(def) });
  } else {
    counted = [];
    for (const m of top.filter(keep).sort(cmp)) {
      counted.push(m);
      rows.push({ def: m, depth: 0, kids: kids(m) });
      if (expanded.has(m.id)) for (const c of byParent.get(m.id).slice().sort(cmp)) rows.push({ def: c, depth: 1, kids: 0 });
      if (C.get("countChildren")) for (const c of byParent.get(m.id) || []) counted.push(c);
    }
  }
  let mods = 0, libs = 0;
  for (const m of counted) { if (!m.library) mods++; else if (C.get("countLibraries")) libs++; }
  return { rows, counts: { mods, libs } };
}

// Label di bawah kolom cari (modmenu.showingMods / showingLibraries / showingModsLibraries)
export function showingLabel({ mods, libs }) {
  const m = mods === 1 ? "mod" : "mods", l = libs === 1 ? "library" : "libraries";
  if (libs === 0) return `Showing ${mods} ${m}`;
  if (mods === 0) return `Showing ${libs} ${l}`;
  return `Showing ${mods} ${m} and ${libs} ${l}`;
}
