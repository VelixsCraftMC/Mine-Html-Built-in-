const TWO_PI = Math.PI * 2;

// Selisih sudut terpendek a - b dalam (-PI, PI]
export function angleDiff(a, b) {
  let d = (a - b) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  else if (d <= -Math.PI) d += TWO_PI;
  return d;
}

// Satu mob di dunia. Posisi = titik kaki (tengah). yaw 0 = menghadap utara (-z), bertambah searah jarum jam (sama dengan kamera).
// p* = nilai tick sebelumnya, dipakai renderer untuk interpolasi antar tick.
export class Mob {
  constructor(type, x, y, z, baby = false) {
    this.type = type;
    this.baby = baby;
    this.x = this.px = x; this.y = this.py = y; this.z = this.pz = z;
    this.vx = this.vy = this.vz = 0;
    this.kbx = this.kbz = 0;                           // dorongan serangan (blok/tick), meluruh oleh gesekan
    this.yaw = this.pyaw = Math.random() * TWO_PI;     // arah badan
    this.headYaw = this.pheadYaw = 0;                  // kepala relatif badan (rad)
    this.headPitch = this.pheadPitch = 0;              // positif = menunduk
    this.onGround = false;
    this.blocked = false;      // tertahan blok saat bergerak horizontal tick ini (memicu lompat)
    this.age = 0;              // umur (tick)
    this.growLeft = baby ? type.growTicks : 0;   // sisa tick sampai dewasa
    this.limbPos = this.plimbPos = 0;            // fase ayun kaki
    this.limbSpeed = this.plimbSpeed = 0;        // 0..1
    this.flap = this.destPos = this.flapping = 0; this.oFlap = this.oDestPos = 0;   // animasi sayap (ChickenEntity)
    this.health = type.health || 4;              // darah (Java: 4 = 2 hati untuk ayam)
    this.hurtTime = 0;                           // sisa tick kedip merah setelah terluka
    this.panicLeft = 0;                          // sisa tick lari panik (PanicGoal)
    this.dying = false;                          // darah habis: roboh, tidak bisa dipukul atau bergerak sendiri
    this.deathTime = 0;                          // tick sejak roboh (0..deathTicks)
    this.persistent = false;   // true = tidak pernah despawn (mis. diberi nama)
    this.dead = false;
    this.ai = { move: "idle", timer: 0, tx: 0, tz: 0, stuck: 0, lx: x, lz: z, look: "none", lookTicks: 0, lookYaw: 0, lookPitch: 0, wait: 0 };
  }

  get width() { return this.baby ? this.type.baby.width : this.type.width; }
  get height() { return this.baby ? this.type.baby.height : this.type.height; }
  get eyeY() { return this.y + (this.baby ? this.type.baby.eye : this.type.eye); }
}
