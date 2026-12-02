import { drawModelIcon } from "../features/blocks/entity-item-icon.js";
import { Display } from "./display.js";
import { RenderTypes } from "./render-types.js";

// Ikon slot (hotbar, inventory, tab). Ukuran TIDAK dibatasi: model yang melewati slot (mis. dari Blockbench) memperlebar kanvas ikon
// dan digambar keluar dari slot ke segala sisi (lihat paintIcon di features/blocks/icon-fit.js). Hanya fit_to_frame: true pada slot gui
// yang menjepit ikon ke dalam bingkai slot.
//
// Mode (properties.icon_mode di blockstate, bawaan dari assets/render/index.json "icon.mode"):
//   "3d" = bentuk 3D lewat slot gui (kubus isometrik atau model Blockbench)
//   "2d" = sprite datar dari properties.icon_texture (jalur di assets/textures, mis. "item/ruby"), atau textures.icon pada model.
//          Ukuran sprite bebas; skala/geser dari "gui2d" di model (item_display_transforms.gui2d), bawaan skala 1 = pas satu slot.
const UV = [[0, 0], [0, 1], [1, 1], [1, 0]];
const CUBE = [
  { key: "top", n: [0, 1, 0], verts: [[0, 16, 0], [0, 16, 16], [16, 16, 16], [16, 16, 0]] },
  { key: "side", n: [0, 0, 1], verts: [[0, 16, 16], [0, 0, 16], [16, 0, 16], [16, 16, 16]] },
  { key: "side", n: [1, 0, 0], verts: [[16, 16, 16], [16, 0, 16], [16, 0, 0], [16, 16, 0]] }
];
const FLAT = { n: [0, 0, 1], verts: [[0, 16, 8], [0, 0, 8], [16, 0, 8], [16, 16, 8]] };
const GUI2D = () => ({ rotation: [0, 0, 0], translation: [0, 0, 0], scale: 1, flat: true, sharp: true });

export function iconMode(def) {
  const m = def.properties.icon_mode || RenderTypes.icon.mode || "3d";
  return m === "2d" && def.iconImage ? "2d" : "3d";
}

// Jumlah baris transparan di atas sprite (px GUI 16), dari semua frame bila beranimasi. Di-cache di def.
function topGap(def) {
  if (def.topGap !== undefined) return def.topGap;
  let gap = 16;
  for (const img of def.frames || [def.iconImage]) {
    const w = img.width, h = img.height, c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    let row = 0;
    scan: for (; row < h; row++) for (let x = 0; x < w; x++) if (d[(row * w + x) * 4 + 3] > 0) break scan;
    gap = Math.min(gap, row * 16 / h);
  }
  return (def.topGap = Math.floor(gap));
}

// Ikon sprite datar (tajam, tanpa bayangan sisi)
function icon2d(def) {
  const g = def.display && def.display.gui2d;
  const gui = g ? { rotation: [0, 0, 0], translation: g.translation.slice(), scale: g.scale[0], flat: true, sharp: true, fit_to_frame: g.fit_to_frame } : GUI2D();
  // icon.lift2d (px GUI, bawaan 1): ikon 2D digeser sedikit ke atas agar tampak di tengah slot, tapi tidak lebih dari baris
  // transparan di atas sprite, jadi sprite yang memenuhi slot (clock) tidak keluar dari slot
  const lift = Math.min(+RenderTypes.icon.lift2d || 0, topGap(def));
  if (lift) gui.translation = [gui.translation[0], gui.translation[1] + lift, gui.translation[2]];
  return drawModelIcon([{ n: FLAT.n, verts: FLAT.verts, uv: UV, image: def.iconImage }], null, 0, gui);
}

// Ikon kubus dari tile sisi; transform dari def.display.gui (Blockbench)
function iconCube(def, images) {
  const gui = def.display.gui;
  const faces = CUBE.map(f => ({ n: f.n, verts: f.verts, uv: UV, image: images.get((def.itemFaces || def.faces)[f.key]) })).filter(f => f.image);
  return drawModelIcon(faces, null, Display.guiYaw(gui), gui);
}

export function buildIcon(def, images) {
  if (iconMode(def) === "2d") return icon2d(def);
  if (def.itemModel) return def.itemModel.icon;
  return iconCube(def, images);
}
