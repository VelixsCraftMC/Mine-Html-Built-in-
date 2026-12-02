import { Registry } from "../../core/registry/registry.js";

// Definisi tab inventory kreatif (satu objek = satu tab):
//   id          string unik
//   title       nama tab (label di panel dan tooltip)
//   kind        "items" (kisi item + scroll) | "search" (kisi item + kolom cari) | "inventory" (tas, tempat sampah)
//   row         "top" | "bottom"       column  0-6 (kolom tab di baris itu)     alignRight  true = merapat ke kanan
//   background  nama tekstur panel di assets/gui/container/creative_inventory/ (tab_items | tab_item_search | tab_inventory)
//   icon        { block: "<id blok>" } atau { item: "<nama>" } -> assets/textures/item/<nama>.png
//   items(query)  [items/search] daftar ID angka blok yang tampil; query = teks pencarian ("" bila bukan search)
//   order       (opsional) urutan; tab pertama = tab yang terbuka pertama kali
const KINDS = ["items", "search", "inventory"];

function validate(def) {
  if (typeof def.title !== "string") return "title wajib berupa string";
  if (!KINDS.includes(def.kind)) return `kind tidak dikenal: ${def.kind}`;
  if (def.row !== "top" && def.row !== "bottom") return "row wajib \"top\" atau \"bottom\"";
  if (!Number.isInteger(def.column) || def.column < 0 || def.column > 6) return "column wajib bilangan bulat 0-6";
  if (typeof def.background !== "string") return "background wajib berupa string";
  if (!def.icon || (typeof def.icon.block !== "string" && typeof def.icon.item !== "string")) return "icon wajib { block } atau { item }";
  if (def.kind !== "inventory" && typeof def.items !== "function") return "tab item wajib punya items(query)";
  return null;
}

export const CreativeTabs = new Registry("Creative", validate);
