import { BlockIcon } from "../../features/blocks/block-icon.js";
import { ICON_RES } from "../../features/blocks/entity-item-icon.js";
import { paintIcon } from "../../features/blocks/icon-fit.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { assetUrl } from "../../core/assets/asset-path.js";

const SPR = "assets/gui/sprites/container/";
const COUNT_H = 10;

function layer(url, css) {
  const d = document.createElement("div");
  d.style.cssText = `position:absolute;width:24px;height:24px;left:-3px;top:-3px;display:none;pointer-events:none;` +
    `background:url('${assetUrl(SPR + url)}') 0 0/24px 24px no-repeat;${PIXELATED}${css || ""}`;
  return d;
}

// Satu slot inventory: area sentuh 18x18 (bingkai sudah ada di tekstur panel), ikon 16x16, jumlah, dan sorotan.
// (x, y) = pojok kiri-atas ikon dalam koordinat panel. kind/index dibaca screen lewat dataset.
export class SlotView {
  constructor(parent, x, y, kind, index) {
    this.kind = kind;
    this.index = index;
    const el = this.el = document.createElement("div");
    el.dataset.k = kind;
    el.dataset.i = String(index);
    el.style.cssText = `position:absolute;left:${x - 1}px;top:${y - 1}px;width:18px;height:18px;touch-action:none;`;
    el._sv = this; el._gx = x - 1; el._gy = y - 1;
    this.back = layer("slot_highlight_back.png");
    const icon = this.icon = document.createElement("canvas");
    icon.width = icon.height = ICON_RES;
    icon.style.cssText = `position:absolute;left:1px;top:1px;width:16px;height:16px;display:none;pointer-events:none;image-rendering:auto;`;
    const count = this.count = document.createElement("canvas");
    count.style.cssText = `position:absolute;top:9px;height:${COUNT_H}px;display:none;pointer-events:none;${PIXELATED}`;
    this.front = layer("slot_highlight_front.png");
    el.append(this.back, icon, count, this.front);
    parent.appendChild(el);
    this.id = -1;
    this.n = -1;
  }

  // Isi slot (n <= 0 = kosong). Menggambar ulang hanya bila isinya berubah.
  set(id, n) {
    const fr = n > 0 ? BlockIcon.frame(id) : 0;   // item beranimasi (compass): frame baru = gambar ulang
    if (id === this.id && n === this.n && fr === this.fr) return;
    this.id = id; this.n = n; this.fr = fr;
    const src = n > 0 ? BlockIcon.get(id, fr) : null;
    this.icon.style.display = src ? "block" : "none";
    if (src) paintIcon(this.icon, src);
    const show = n > 1;
    this.count.style.display = show ? "block" : "none";
    if (show) {
      const txt = String(n), tw = textWidth(txt);
      drawSegs(this.count, [{ text: txt, color: "white" }], tw + 1, COUNT_H);   // +1 kolom untuk bayangan
      this.count.style.width = (tw + 1) + "px";
      this.count.style.left = (18 - tw) + "px";   // tepi kanan teks = tepi kanan ikon + 1, seperti Minecraft
    }
  }

  highlight(on) {
    const v = on ? "block" : "none";
    this.back.style.display = v;
    this.front.style.display = v;
  }

  moveTo(x, y) {
    this.el.style.left = (x - 1) + "px";
    this.el.style.top = (y - 1) + "px";
  }

  dispose() {
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el._sv = null;
    this.el = this.icon = this.count = this.back = this.front = null;
  }
}
