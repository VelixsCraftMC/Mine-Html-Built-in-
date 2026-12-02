import { SUGGEST_ROWS, SUGGEST_ROW_H, SUGGEST_BG, SUGGEST_Z } from "../../features/chat/chat-config.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";

const TEXT_H = 10;  // tinggi canvas teks (px GUI)
const PAD = 1;      // jarak teks ke tepi kotak (px GUI)
const WHEEL_ROW = 40; // deltaY roda (px) per satu baris gulir

// Kotak saran command ala Minecraft Java: daftar di atas kolom input, saran terpilih kuning, lainnya abu-abu.
// Dibangun dalam piksel perangkat bulat (wadah scale(1/dpr)) seperti ChatView, jadi tetap tajam.
// Baris punya data-sg = indeks saran, dipakai layar chat untuk ketukan.
export class SuggestBox {
  constructor(parent) {
    this.el = document.createElement("div");
    this.el.style.cssText = `position:fixed;left:0;bottom:0;transform-origin:0 100%;display:none;pointer-events:auto;` +
      `z-index:${SUGGEST_Z};white-space:pre;`;
    parent.appendChild(this.el);
    this.key = null;
    this.off = 0;        // indeks saran pertama yang tampil (bilangan bulat: gulir kaku per baris)
    this.listKey = null; // daftar saran yang sedang ditampilkan (berubah = gulir kembali ke atas)
    this.selSeen = null; // pilihan terakhir (berubah = pastikan baris terpilih terlihat)
    this.count = 0;
    this.wheelAcc = 0;   // roda/trackpad: geseran kecil dikumpulkan, satu baris per WHEEL_ROW
    this.onScroll = null; // (off) => void: dipanggil layar chat supaya pilihan (Tab) ikut ke baris yang terlihat
    this.onWheel = e => {
      e.preventDefault();
      e.stopPropagation();
      const d = e.deltaMode === 1 ? e.deltaY * WHEEL_ROW : e.deltaMode === 2 ? e.deltaY * WHEEL_ROW * SUGGEST_ROWS : e.deltaY;
      this.wheelAcc += d;
      const n = Math.trunc(this.wheelAcc / WHEEL_ROW);
      if (n !== 0) { this.wheelAcc -= n * WHEEL_ROW; this.scrollBy(n); }
    };
    this.el.addEventListener("wheel", this.onWheel, { passive: false });
    this.redraw = null;  // ulangi gambar terakhir setelah digulir
  }

  // Gulir n baris (positif = ke saran berikutnya). Hanya bila daftar lebih panjang dari SUGGEST_ROWS.
  scrollBy(n) {
    const max = Math.max(0, this.count - SUGGEST_ROWS), next = Math.min(max, Math.max(0, this.off + n));
    if (next === this.off) return false;
    this.off = next;
    this.key = null;
    if (this.onScroll) this.onScroll(next);   // layar chat menyesuaikan pilihan lalu menggambar ulang
    else if (this.redraw) this.redraw();
    return true;
  }

  // list: string[]; sel: indeks terpilih; x, bottom, screenW: piksel perangkat; k: piksel perangkat per px GUI
  // tip = true: tooltip error/pemakaian (satu baris, teks putih, tanpa pilihan) alih-alih daftar saran
  show({ list, sel, x, bottom, k, dpr, screenW, tip = false }) {
    const lk = list.join("\u0001"), max = Math.max(0, list.length - SUGGEST_ROWS);
    if (lk !== this.listKey) { this.listKey = lk; this.off = 0; this.selSeen = null; }
    if (sel !== this.selSeen) { // pilihan berganti (panah/Tab): bawa baris terpilih ke dalam jendela
      this.selSeen = sel;
      if (sel >= 0 && sel < this.off) this.off = sel;
      else if (sel >= this.off + SUGGEST_ROWS) this.off = sel - SUGGEST_ROWS + 1;
    }
    this.off = Math.min(max, Math.max(0, this.off));
    this.count = list.length;
    this.redraw = () => this.show({ list, sel, x, bottom, k, dpr, screenW, tip });
    const off = this.off;
    const key = `${lk}|${sel}|${off}|${x}|${bottom}|${k}|${dpr}|${screenW}|${tip}`;
    if (key === this.key) return;
    this.key = key;
    const rows = list.slice(off, off + SUGGEST_ROWS);
    let wText = 0;
    for (const t of rows) wText = Math.max(wText, textWidth(t));
    const wBox = wText + PAD * 2, left = Math.max(0, Math.min(x, screenW - wBox * k));
    const el = this.el;
    el.textContent = "";
    rows.forEach((text, i) => {
      const d = document.createElement("div");
      d.dataset.sg = String(off + i);
      d.style.cssText = `position:relative;width:${wBox * k}px;height:${SUGGEST_ROW_H * k}px;background:${SUGGEST_BG};`;
      const cv = document.createElement("canvas");
      drawSegs(cv, [{ text, color: tip ? "white" : off + i === sel ? "yellow" : "gray" }], wText, TEXT_H);
      cv.style.cssText = `position:absolute;left:${PAD * k}px;top:${k}px;width:${wText * k}px;height:${TEXT_H * k}px;` +
        `pointer-events:none;${PIXELATED}`;
      d.appendChild(cv);
      el.appendChild(d);
    });
    // Titik-titik di tepi (seperti Minecraft Java): ada saran lain di atas (tepi atas) / di bawah (tepi bawah)
    if (!tip && off > 0) el.appendChild(SuggestBox.dots(wBox, k, "top"));
    if (!tip && off + SUGGEST_ROWS < list.length) el.appendChild(SuggestBox.dots(wBox, k, "bottom"));
    el.style.transform = `scale(${1 / dpr}) translate(${left}px,${-bottom}px)`;
    el.style.display = "block";
  }

  // Garis titik putih 1 px GUI (selang-seling) selebar kotak, menempel di luar tepi atas/bawah kotak
  static dots(wBox, k, edge) {
    const d = document.createElement("div");
    d.style.cssText = `position:absolute;left:0;${edge}:${-k}px;width:${wBox * k}px;height:${k}px;pointer-events:none;` +
      `background:repeating-linear-gradient(90deg,#fff 0,#fff ${k}px,transparent ${k}px,transparent ${2 * k}px);`;
    return d;
  }

  hide() {
    this.el.style.display = "none";
    this.key = null;
  }

  dispose() {
    this.el.removeEventListener("wheel", this.onWheel);
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.el = null;
  }
}
