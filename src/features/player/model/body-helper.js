const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const MAX_NECK_TURN = 75 * DEG;   // batas putar leher Minecraft
const DRAG_THRESHOLD = 50 * DEG;  // di atas ini badan ikut terseret
const BACKWARD_ANGLE = 95 * DEG;  // arah gerak berbeda > 95 derajat dari kepala = mundur: badan menghadap berlawanan arah gerak
const MOVE_MIN_SPEED = 1.0;       // blok/detik; Java: kuadrat jarak per tick > 0,0025 (0,05 blok/tick = 1 blok/detik)
const TICK_MS = 50;               // 1 tick Minecraft = 50 ms

// Perilaku yaw badan ala Minecraft Java (LivingEntity.tickHeadTurn): badan menyusul ARAH GERAK (bukan arah kepala) 30% per tick,
// lalu dibatasi 75 derajat dari kepala. Jalan menyamping = badan miring ke samping, mundur = badan tetap menghadap depan.
// Tidak tergantung FPS.
export class BodyHelper {
  constructor() {
    this.bodyYaw = 0;
  }

  static wrapAngle(angle) {
    return angle - TWO_PI * Math.floor((angle + Math.PI) / TWO_PI);
  }

  // Yaw sasaran badan (konvensi kamera: maju = (sin yaw, -cos yaw)), atau null bila badan tidak perlu menyusul.
  // attacking: memukul -> badan menghadap arah kepala. vx/vz: kecepatan dunia horizontal (blok/detik).
  static target(headYaw, vx, vz, attacking) {
    if (attacking) return headYaw;
    if (Math.hypot(vx, vz) <= MOVE_MIN_SPEED) return null;
    const k = Math.atan2(vx, -vz);   // arah gerak
    return Math.abs(BodyHelper.wrapAngle(headYaw - k)) > BACKWARD_ANGLE ? k + Math.PI : k;
  }

  // target: hasil target() atau null (diam: badan hanya dibatasi oleh leher)
  update(headYaw, dtMs, target = null) {
    if (target !== null) {
      const d = BodyHelper.wrapAngle(target - this.bodyYaw);
      this.bodyYaw += d * (1 - Math.pow(0.7, dtMs / TICK_MS));
    }
    let delta = BodyHelper.wrapAngle(headYaw - this.bodyYaw);
    if (delta > MAX_NECK_TURN) delta = MAX_NECK_TURN;
    else if (delta < -MAX_NECK_TURN) delta = -MAX_NECK_TURN;
    this.bodyYaw = headYaw - delta;

    if (Math.abs(delta) > DRAG_THRESHOLD) {
      this.bodyYaw += delta * (1 - Math.pow(0.8, dtMs / TICK_MS));
    }
    return this.bodyYaw;
  }

  getYaw() {
    return this.bodyYaw;
  }
}
