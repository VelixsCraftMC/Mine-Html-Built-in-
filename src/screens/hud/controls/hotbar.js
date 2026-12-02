import { Hotbar } from "../widgets/hotbar.js";

// Hotbar 9 slot di bawah-tengah, menempel ke dasar layar. Blok yang dihancurkan masuk ke sini; ketuk slot untuk memilih.
export default {
  id: "hotbar",
  type: "custom",
  anchor: "bottom-center",
  size: 1,
  create: (parent, ctx) => new Hotbar(parent, ctx)
};
