import { PIXELATED } from "../../features/chat/pixel-text.js";
import { assetUrl } from "../../core/assets/asset-path.js";

const BG = "assets/gui/";
const tile = (name, w, h) => `background:url(${assetUrl(BG + name + ".png")}) 0 0/${w}px ${h}px;${PIXELATED}`;

// Latar layar Mods: header + footer selebar layar (inworld_menu_background), dan DUA panel terpisah (daftar kiri, deskripsi kanan) berlatar
// inworld_menu_list_background dengan pemisah 2 px di atas/bawahnya. Celah antar panel dibiarkan tembus pandang (dunia terlihat).
// Semua tembus pandang. Dipasang LEBIH DULU daripada isi lain supaya di bawahnya.
export class ModsChrome {
  constructor(stage) {
    const mk = () => { const d = document.createElement("div"); d.style.cssText = "position:absolute;pointer-events:none;"; stage.appendChild(d); return d; };
    this.head = mk(); this.foot = mk();
    this.left = mk(); this.right = mk();
    this.lt = mk(); this.lb = mk(); this.rt = mk(); this.rb = mk();
    this.g = null;
  }

  area(el, x0, y0, x1, y1, bg) {
    el.style.cssText += `left:${x0}px;top:${y0}px;width:${Math.max(0, x1 - x0)}px;height:${Math.max(0, y1 - y0)}px;display:${x1 > x0 && y1 > y0 ? "block" : "none"};${bg}`;
  }

  // g = { W, H, ox0, oy0, k, listTop, listBottom, paneW, rightX } (px GUI kecuali W, H, ox0, oy0, k)
  place(g) {
    this.g = g;
    const { W, H, ox0, oy0, k } = g, top = oy0 + g.listTop * k, bottom = oy0 + g.listBottom * k, lx1 = ox0 + g.paneW * k, rx0 = ox0 + g.rightX * k;
    const bar = name => `${tile(name, 32 * k, 2 * k)};background-repeat:repeat-x;`;
    const fill = tile("inworld_menu_background", 16 * k, 16 * k), list = tile("inworld_menu_list_background", 16 * k, 16 * k);
    this.area(this.head, 0, 0, W, top, fill);
    this.area(this.foot, 0, bottom, W, H, fill);
    this.area(this.left, 0, top, lx1, bottom, list);
    this.area(this.lt, 0, top - 2 * k, lx1, top, bar("inworld_header_separator"));
    this.area(this.lb, 0, bottom, lx1, bottom + 2 * k, bar("inworld_footer_separator"));
    this.rx0 = rx0;
    this.placeRight(g.rightTop === undefined ? g.listTop : g.rightTop);
  }

  // Panel kanan dimulai di y = top (px GUI); null = disembunyikan (tidak ada mod terpilih)
  placeRight(topGui) {
    const { W, ox0, oy0, k } = this.g, bottom = oy0 + this.g.listBottom * k;
    if (topGui === null) { this.area(this.right, 0, 0, 0, 0, ""); this.area(this.rt, 0, 0, 0, 0, ""); this.area(this.rb, 0, 0, 0, 0, ""); return; }
    const top = oy0 + topGui * k, bar = name => `${tile(name, 32 * k, 2 * k)};background-repeat:repeat-x;`;
    this.area(this.right, this.rx0, top, W, bottom, tile("inworld_menu_list_background", 16 * k, 16 * k));
    this.area(this.rt, this.rx0, top - 2 * k, W, top, bar("inworld_header_separator"));
    this.area(this.rb, this.rx0, bottom, W, bottom + 2 * k, bar("inworld_footer_separator"));
  }

  dispose() { this.head = this.foot = this.left = this.right = this.lt = this.lb = this.rt = this.rb = this.g = null; }
}
