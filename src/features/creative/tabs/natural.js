import { ItemCatalog } from "../item-catalog.js";

// Natural Blocks: blok dengan properties.creative_tab = "natural". Ikon = grass block, seperti Minecraft.
export default {
  id: "natural",
  title: "Natural Blocks",
  kind: "items",
  row: "top",
  column: 0,
  background: "tab_items",
  icon: { block: "grass_block" },
  order: 0,
  items: () => ItemCatalog.forTab("natural")
};
