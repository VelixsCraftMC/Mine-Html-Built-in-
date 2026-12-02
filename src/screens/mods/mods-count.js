import { ModRegistry } from "../../core/mods/mod-registry.js";
import { parentOf } from "../../core/mods/mod-tree.js";
import { ModMenuConfig as C } from "./mods-config.js";

// Jumlah mod untuk tombol "Mods" di menu jeda: mod terpasang yang dihitung menurut opsi Children / Libraries
export function modTotal() {
  let n = 0;
  for (const m of ModRegistry.list()) {
    if (m.library && !C.get("countLibraries")) continue;
    if (parentOf(m) && !C.get("countChildren")) continue;
    n++;
  }
  return n;
}

// Label tombol Mods di menu jeda. Opsi Mod Count = Mods Button / Both menambah " (n)"; Easter Eggs memberi tanggapan untuk 69 dan 420.
export function modsButtonLabel() {
  const loc = C.get("modCountLocation");
  if (loc !== 1 && loc !== 2) return "Mods";
  const n = modTotal(), egg = C.get("easterEggs");
  if (egg && n === 69) return `Mods (${n} loaded... nice)`;
  if (egg && n === 420) return `Mods (${n} loaded... blaze it)`;
  return `Mods (${n})`;
}
