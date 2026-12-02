import { buildSpriteItem } from "../../render/sprite-item.js";
import { Display } from "../../render/display.js";

// Model item pintu dari tekstur item datar (door_wood.png): sprite dua sisi + sisi tepi per piksel (seperti item "generated" Java),
// dibangun oleh render/sprite-item.js. Tangan memakai display item datar Java; ikon = sprite itu sendiri (tajam, tanpa penghalusan).
const ICON_LIFT = 1;   // px GUI: sprite pintu menempel di dasar tekstur (2 px kosong di atas), jadi ikon dinaikkan sedikit agar tampak di tengah slot

export function buildDoorItemModel(entityData) {
  const base = Display.normalize({}, true);   // orang pertama: pose item datar Java (assets/render/index.json display_2d), sama dengan semua blok ikon 2D
  const hand = base.firstperson_righthand;
  const third = { rotation: [0, 0, 0], translation: [0, 3, 1], scale: [0.55, 0.55, 0.55] };   // orang ketiga: display item datar Java
  const display = { firstperson_righthand: hand, firstperson_lefthand: hand, thirdperson_righthand: third, thirdperson_lefthand: third };
  return buildSpriteItem(entityData.images.item, display, ICON_LIFT);
}
