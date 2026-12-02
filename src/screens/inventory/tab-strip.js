import { BlockIcon } from "../../features/blocks/block-icon.js";
import { ICON_RES } from "../../features/blocks/entity-item-icon.js";
import { paintIcon } from "../../features/blocks/icon-fit.js";
import { BlockTypes } from "../../features/blocks/block-types.js";
import { PIXELATED } from "../../features/chat/pixel-text.js";
import { tabRect, TAB_W, TAB_H } from "./panel-layout.js";
import { InvAssets, SPR_TAB, ITEM_DIR } from "./inv-assets.js";
import { assetUrl } from "../../core/assets/asset-path.js";

function layer(url) {
  const d = document.createElement("div");
  d.style.cssText = `position:absolute;left:0;top:0;width:${TAB_W}px;height:${TAB_H}px;pointer-events:none;display:none;` +
    `background:url('${assetUrl(url)}') 0 0/${TAB_W}px ${TAB_H}px no-repeat;${PIXELATED}`;
  return d;
}

// Deretan tab (atas dan bawah panel). Tab terpilih digambar di atas panel, yang lain di bawahnya.
// Tiap tab membawa DUA lapis sprite (terpilih / tidak) yang hanya ditukar tampil-sembunyi, tidak pernah diganti gambarnya,
// jadi pindah tab tidak memicu pemuatan ulang gambar (sumber kedipan). Elemen tab membawa dataset k="tab", i=<id tab>.
export class TabStrip {
  constructor(parent, defs) {
    this.items = [];
    for (let n = 0; n < defs.length; n++) {
      const def = defs[n], r = tabRect(def);
      const el = document.createElement("div");
      el.dataset.k = "tab";
      el.dataset.i = def.id;
      el._gx = r.x; el._gy = r.y;
      el.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${TAB_W}px;height:${TAB_H}px;touch-action:none;${PIXELATED}`;
      const col = def.column + 1;
      const off = layer(`${SPR_TAB}tab_${def.row}_unselected_${col}.png`);
      const on = layer(`${SPR_TAB}tab_${def.row}_selected_${col}.png`);
      off.style.display = "block";
      const icon = document.createElement("canvas");
      icon.width = icon.height = ICON_RES;
      icon.style.cssText = `position:absolute;left:5px;top:${def.row === "top" ? 9 : 7}px;width:16px;height:16px;pointer-events:none;image-rendering:auto;`;
      el.append(off, on, icon);
      parent.appendChild(el);
      this.items.push({ def, el, icon, on, off });
      this.paint(def, icon);
    }
  }

  paint(def, cv) {
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    if (def.icon.block) {
      const src = BlockIcon.get(BlockTypes.idOf(def.icon.block));
      if (src) paintIcon(cv, src);
      return;
    }
    const id = BlockTypes.idOf(def.icon.item);   // item terdaftar di blockstate (compass): ikonnya hidup, jarum menunjuk spawn
    if (id) {
      cv._fr = BlockIcon.frame(id);
      const src = BlockIcon.get(id, cv._fr);
      if (src) { paintIcon(cv, src); return; }
    }
    const url = `${ITEM_DIR}${def.icon.item}.png`, ready = InvAssets.image(url);
    const draw = im => g.drawImage(im, 0, 0, im.width, im.width, 0, 0, ICON_RES, ICON_RES);   // atlas tegak: frame pertama saja
    if (ready) { draw(ready); return; }   // sudah dimuat di depan: langsung tergambar
    const img = new Image();
    img.onload = () => { if (cv.isConnected) draw(img); };
    img.src = url;
  }

  // Ikon tab item beranimasi digambar ulang bila frame-nya berganti
  tick() {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], n = it.def.icon.item;
      if (!n) continue;
      const id = BlockTypes.idOf(n);
      if (id && BlockIcon.frame(id) !== it.icon._fr) this.paint(it.def, it.icon);
    }
  }

  select(id) {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], sel = it.def.id === id;
      it.on.style.display = sel ? "block" : "none";
      it.off.style.display = sel ? "none" : "block";
      it.el.style.zIndex = sel ? "3" : "0";
    }
  }

  dispose() {
    for (let i = 0; i < this.items.length; i++) {
      const el = this.items[i].el;
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    this.items = [];
  }
}
