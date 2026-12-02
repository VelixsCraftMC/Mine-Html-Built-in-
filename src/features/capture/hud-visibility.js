// Status sembunyikan HUD (F1 di Minecraft Java). ctx.hudVis.hidden dibaca HudScreen tiap frame: true = seluruh HUD (tombol sentuh, hotbar,
// bar Survival, crosshair, riwayat chat, nama benda) disembunyikan; dunia, layar F3, dan screen lain (menu, inventory, chat) tidak terpengaruh.
// Kontrol HUD ber-flag stay:true (tombol F1 dan F2) tetap tampil (mode transparan) supaya layar sentuh bisa memunculkan HUD lagi dan mengambil screenshot; keduanya ikut tergambar di screenshot.
export class HudVisibility {
  constructor() { this.hidden = false; }

  set(v) {
    this.hidden = !!v;
    return this.hidden;
  }

  toggle() { return this.set(!this.hidden); }
}
