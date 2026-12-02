import { SwingAnim } from "./swing-anim.js";
import { LimbSwing } from "./limb-swing.js";

const TICK_MS = 50;

// Status animasi pemain. Sumber aksi (sentuh sekarang, entity/blok nanti)
// cukup mengimplementasikan consumeAttack() dan isMining().
export class PlayerAnimator {
  constructor() {
    this.swing = new SwingAnim();
    this.swingOff = new SwingAnim();   // lengan kiri (memasang blok dari offhand)
    this.limb = new LimbSwing();
    this.ageMs = 0;
    this.mainLeft = false;             // true = tangan utama kiri: ayunan utama di lengan kiri, ayunan offhand di lengan kanan
  }

  // moveDist: jarak horizontal yang ditempuh pemain selama dtMs (untuk ayunan jalan)
  // offPlaced: blok baru dipasang dari tangan kiri (lengan kiri yang mengayun; ketukan itu tidak mengayunkan lengan kanan)
  // canMine: false = tidak ada blok yang dibidik; tahan di udara kosong tidak mengayun (tap tetap mengayun, seperti meleset)
  update(dtMs, actions, moveDist = 0, offPlaced = false, canMine = true) {
    this.ageMs += dtMs;
    this.limb.update(moveDist, dtMs);
    if (actions) {
      if (actions.consumeAttack() && !offPlaced) this.swing.swing();
      if (actions.isMining() && canMine) this.swing.swing();   // isMining dipanggil selalu agar status tahan tetap akurat
    }
    if (offPlaced) this.swingOff.swing();
    this.swing.update(dtMs);
    this.swingOff.update(dtMs);
  }

  // ageInTicks Minecraft (dipakai napas idle)
  get age() {
    return this.ageMs / TICK_MS;
  }

  get limbPos() {
    return this.limb.pos;
  }

  get limbSpeed() {
    return this.limb.speed;
  }

  get swinging() {
    return this.swing.active || this.swingOff.active;
  }

  // Progres ayunan per lengan (ArmPose): menyesuaikan pengaturan Main Hand
  get rightProgress() {
    return this.mainLeft ? this.swingOff.progress : this.swing.progress;
  }

  get leftProgress() {
    return this.mainLeft ? this.swing.progress : this.swingOff.progress;
  }

  get swingProgress() {
    return this.swing.progress;
  }

  get offProgress() {
    return this.swingOff.progress;
  }
}
