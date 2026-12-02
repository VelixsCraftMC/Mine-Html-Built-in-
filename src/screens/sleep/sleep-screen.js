import { ChatScreen } from "../chat/chat-screen.js";
import { MenuButton } from "../pause/menu-button.js";
import { submitChat } from "../../features/chat/chat-commands.js";
import { BedText } from "../../features/bed/bed-config.js";

const BTN_W = 200;     // tombol Leave Bed: 200 x 20 px GUI (InBedChatScreen)
const BTN_H = 20;
const BTN_GAP = 6;     // jarak tombol ke kolom input (px GUI)

// Layar tidur (InBedChatScreen Java): kolom chat TERBUKA + riwayat penuh, jadi pemain bisa mengobrol sambil berbaring, dan tombol "Leave Bed"
// di atas kolom input. Mewarisi ChatScreen. Bedanya: Enter / Kirim tidak menutup layar (kolom dikosongkan), ketukan di luar kolom tidak menutup,
// dan menutup layar (tombol Leave Bed, Esc, tombol kembali) = bangun dari bed. Di layar sentuh kolom tidak langsung fokus (papan ketik
// tidak otomatis menutupi pandangan): ketuk kolom untuk mengetik.
export class SleepScreen extends ChatScreen {
  constructor(ctx) {
    super(ctx);
    this.extraGui = BTN_H + BTN_GAP;
    this.stage = document.createElement("div");   // wadah dalam piksel perangkat (scale 1/dpr), sama dengan menu lain
    this.stage.style.cssText = "position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:9992;";
    this.root.appendChild(this.stage);
    this.leave = new MenuButton(this.stage, { id: "leave", x: 0, y: 0, w: BTN_W, label: BedText.leave }, true, () => this.close());
  }

  onShow(params) {
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) { this.refreshSuggest(true); return; }
    super.onShow(params);
  }

  onPlaced({ k, dpr, realH, insetDev, pad, barH }) {
    this.stage.style.transform = `scale(${1 / dpr})`;
    const wDev = Math.round(window.innerWidth * dpr);
    this.leave.place(Math.floor((wDev - BTN_W * k) / 2), realH * dpr - (insetDev + pad + barH + (BTN_GAP + BTN_H) * k), k);
  }

  ignoresTouch(target) {
    return this.stage.contains(target);
  }

  outsideTap() {
    if (this.input) this.input.blur();   // menutup papan ketik; tetap di tempat tidur
  }

  // Kirim lalu tetap di layar tidur: kolom dikosongkan, riwayat kembali ke pesan terbaru
  submit() {
    if (!this.ctx) return;
    submitChat(this.ctx, this.input.value);
    this.input.value = "";
    this.refreshSuggest(true);
    this.view.scrollBy(-1e6);
  }

  // Menutup layar = bangun
  close() {
    const c = this.ctx;
    if (!c) return;
    if (c.player.sleeping && c.sleep) c.sleep.wake(true);
    else if (c.screens) c.screens.close("sleep");
  }

  onHide() {
    const c = this.ctx;
    if (c && c.player.sleeping && c.sleep) c.sleep.wake(true);   // ditutup lewat jalan lain (tombol kembali): tetap bangun
  }

  dispose() {
    if (this.leave) this.leave.dispose();
    this.leave = this.stage = null;
    super.dispose();
  }
}
