import { BlockTypes } from "./block-types.js";
import { buildIcon } from "../../render/icon-render.js";
import { ItemAnim } from "../items/index.js";

const cache = new Map();

// Ikon blok untuk hotbar/inventory (kanvas diperlebar bila model keluar dari slot, lihat paintIcon). Di-cache per blok (dan per frame
// untuk item beranimasi seperti compass). Cara menggambar (3D kubus/model Blockbench atau sprite 2D) ada di src/render/icon-render.js;
// transform dari assets/render/index.json dan item_display_transforms milik model blok.
export const BlockIcon = {
  get(numId, frame = 0) {
    const key = frame ? numId + ":" + frame : numId;
    if (cache.has(key)) return cache.get(key);
    const def = BlockTypes.get(numId);
    if (!def) return null;
    const icon = buildIcon(frame && def.frames ? { ...def, iconImage: def.frames[frame] } : def, BlockTypes.images);
    cache.set(key, icon);
    return icon;
  },

  // Frame animasi item numId saat ini (0 bila bukan item beranimasi); tampilan membandingkannya untuk tahu kapan menggambar ulang
  frame(numId) {
    const d = BlockTypes.get(numId);
    return d && d.frames ? ItemAnim.frameOf(d) : 0;
  },

  animated(numId) {
    const d = BlockTypes.get(numId);
    return !!(d && d.frames);
  }
};
