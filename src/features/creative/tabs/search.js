import { ItemCatalog } from "../item-catalog.js";

// Search Items: semua item, disaring oleh teks di kolom cari. Pojok kanan atas, ikon kompas.
export default {
  id: "search",
  title: "Search Items",
  kind: "search",
  row: "top",
  column: 6,
  alignRight: true,
  background: "tab_item_search",
  icon: { item: "compass" },
  order: 10,
  items: query => ItemCatalog.search(query)
};
