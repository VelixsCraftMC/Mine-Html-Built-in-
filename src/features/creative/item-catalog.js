import { BlockTypes } from "../blocks/block-types.js";

// Daftar item yang bisa diambil dari inventory kreatif = semua blok terdaftar, kecuali properties.creative === false
// (mis. bedrock, seperti Minecraft). properties.creative_tab mengelompokkan blok ke tab ("natural", dst.).
const visible = d => !!d && d.properties.creative !== false;
const all = () => BlockTypes.defs.filter(visible);
const norm = s => String(s).toLowerCase().trim();

export const ItemCatalog = {
  forTab(tab) {
    return all().filter(d => d.properties.creative_tab === tab).map(d => d.numId);
  },

  // Cocok bila nama tampilan ("Grass Block") atau id ("grass_block") memuat teks yang dicari
  search(query) {
    const q = norm(query);
    if (!q) return all().map(d => d.numId);
    const key = q.replace(/\s+/g, "_");
    return all().filter(d => norm(d.name).includes(q) || d.id.includes(key)).map(d => d.numId);
  },

  // id tab kreatif tempat item berada ("natural", dst.), "" bila tidak dikelompokkan
  tabIdOf(numId) {
    const d = BlockTypes.get(numId);
    return d && d.properties.creative_tab ? d.properties.creative_tab : "";
  },

  nameOf(numId) {
    const d = BlockTypes.get(numId);
    return d ? d.name : "";
  }
};
