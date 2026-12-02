import { PIXELATED } from "../../features/chat/pixel-text.js";
import { assetUrl } from "../../core/assets/asset-path.js";

const BG = "assets/gui/";
export const HEAD_H = 33;   // tinggi header (px GUI), sama dengan Minecraft Java
export const FOOT_H = 33;   // tinggi footer (px GUI)

const tile = (name, w, h) => `background:url(${assetUrl(BG + name + ".png")}) 0 0/${w}px ${h}px;${PIXELATED}`;

// Latar layar pengaturan dalam dunia ala Minecraft Java: header + footer (tekstur inworld_menu_background), daftar di tengah
// (inworld_menu_list_background), dan pemisah 2 px (garis atas menempel di dalam tepi bawah header, garis bawah di dalam tepi atas footer). Semua tembus pandang, jadi dunia di belakang tetap terlihat.
// Dipakai Options dan Skin Customisation. Dipasang LEBIH DULU daripada tombol/judul supaya tombol tampil di atasnya.
export class MenuChrome {
  constructor(stage) {
    const mk = () => { const d = document.createElement("div"); d.style.cssText = "position:absolute;left:0;pointer-events:none;"; stage.appendChild(d); return d; };
    this.key = "";
    this.list = mk(); this.head = mk(); this.foot = mk(); this.sepTop = mk(); this.sepBottom = mk();
  }

  // g = { W, H, oy0, k, head?, foot? }: lebar/tinggi layar (px perangkat), offset vertikal kisi GUI, skala GUI,
  // dan (opsional) tinggi header/footer dalam px GUI bila layar butuh selain 33 (mis. layar Mods: header berkolom cari); 0 = tanpa bagian itu
  place(g) {
    const { W, H, oy0, k } = g;
    const hh = g.head != null ? g.head : HEAD_H, fh = g.foot != null ? g.foot : FOOT_H;   // 0 = tanpa header / tanpa footer
    const top = oy0 + hh * k, bottom = fh > 0 ? H - oy0 - fh * k : H;   // tanpa footer: daftar menyambung sampai tepi layar
    const key = `${W}|${H}|${oy0}|${k}|${hh}|${fh}`;
    if (key === this.key) return;   // ukuran sama (resize beruntun / dpr berkedip): tanpa tulis gaya ulang, gambar latar tidak diurai ulang
    this.key = key;
    // geometri lewat properti langsung; teks gaya latar (url + ukuran ubin) hanya ditulis ulang bila berubah (skala k berganti),
    // karena menulis cssText membuat peramban mengurai gaya dan memuat ulang latar
    const area = (el, y0, y1, bg) => {
      if (el._bg !== bg) { el._bg = bg; el.style.cssText = "position:absolute;left:0;pointer-events:none;" + bg; }
      el.style.top = y0 + "px"; el.style.width = W + "px"; el.style.height = Math.max(0, y1 - y0) + "px";
    };
    const bar = (name) => `${tile(name, 32 * k, 2 * k)};background-repeat:repeat-x;`;
    area(this.head, 0, top, tile("inworld_menu_background", 16 * k, 16 * k));
    area(this.foot, bottom, H, tile("inworld_menu_background", 16 * k, 16 * k));
    area(this.list, top, bottom, tile("inworld_menu_list_background", 16 * k, 16 * k));
    area(this.sepTop, top - 2 * k, top, bar("inworld_header_separator"));
    area(this.sepBottom, bottom, bottom + 2 * k, bar("inworld_footer_separator"));
    this.sepTop.style.display = hh > 0 ? "block" : "none";
    this.sepBottom.style.display = fh > 0 ? "block" : "none";
    this.head.style.display = hh > 0 ? "block" : "none";
    this.foot.style.display = fh > 0 ? "block" : "none";
  }

  dispose() { this.list = this.head = this.foot = this.sepTop = this.sepBottom = null; }
}
