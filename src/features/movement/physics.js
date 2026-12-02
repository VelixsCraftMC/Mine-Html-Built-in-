import { MoveConfig as C } from "./config.js";

const EPS = 1e-4;
const noGround = () => 0;

// Fisika pemain berbasis waktu (bukan per frame): jalan, jongkok, lompat, terbang.
// getGround(x, y, z) -> tinggi permukaan tempat berpijak; world nanti cukup menyuplai fungsi ini.
export class PlayerPhysics {
  // getCollider() -> tabrakan blok atau null (opsional)
  constructor(getGround = noGround, getCollider = null) {
    this.getGround = getGround;
    this.getCollider = getCollider;
    this.prevForward = false;
    this.jumpCd = 0;   // sisa jeda lompat (ms)
  }

  update(s, input, yaw, dtMs) {
    const dt = dtMs / 1000;
    const v = s.vel;
    if (this.jumpCd > 0) this.jumpCd -= dtMs;
    const spec = s.spectator && !s.dead; // spectator yang sudah mati kehilangan terbang: jatuh bebas ke void seperti pemain lain
    const toggle = input.consumeFlyToggle();
    if (spec) {
      s.flying = true; // spectator selalu terbang; tap lompat dua kali tidak menghentikannya
    } else if (toggle && !s.survival) { // survival: tidak bisa terbang (toggle dibuang)
      s.flying = !s.flying;
      v[1] = 0;
      if (s.flying) input.sneak = false; // sneak yang masih aktif akan langsung menurunkan pemain
    }
    s.sneaking = input.sneak;

    if (!s.canSprint) input.sprint = false; // survival dengan lapar <= 6 tidak bisa lari

    // Lari berhenti saat tombol maju dilepas atau jongkok (kecuali sedang terbang)
    if (input.sprint && ((this.prevForward && !input.forward) || (input.sneak && !s.flying))) input.sprint = false;
    this.prevForward = input.forward;
    s.sprinting = input.sprint && input.forward;

    // Arah input -> arah dunia (maju = (sin yaw, -cos yaw), kanan = (cos yaw, sin yaw))
    const an = input.stick; // joystick analog: dorongan sebagian = lebih pelan
    let ax = an ? input.sx : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let az = an ? input.sz : (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const len = Math.hypot(ax, az);
    if (len > 1 || (!an && len > 0)) { ax /= len; az /= len; }
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    const sp = s.sprinting;
    const speed = spec ? C.spectatorFlySpeed * (sp ? C.spectatorSprintMul : 1)
      : s.flying ? C.flySpeed * (sp ? C.flySprintMul : 1)
      : (s.sneaking ? C.sneakSpeed : C.walkSpeed * (sp ? C.sprintMul : 1));
    const tx = (cs * ax + sn * az) * speed;
    const tz = (sn * ax - cs * az) * speed;

    const k = s.flying ? 1 - Math.pow(C.flyDamp, dt)
      : (s.onGround ? 1 - Math.pow(C.groundDamp, dt) : 1 - Math.pow(C.airDamp, dt));
    v[0] += (tx - v[0]) * k;
    v[2] += (tz - v[2]) * k;

    if (s.flying) {
      const up = spec ? C.spectatorUpSpeed : C.flyUpSpeed, down = spec ? C.spectatorDownSpeed : C.flyDownSpeed;
      const ty = (input.jump ? up : 0) - (s.sneaking || input.down ? down : 0);
      v[1] += (ty - v[1]) * (1 - Math.pow(C.flyVertDamp, dt));
    } else {
      if (s.onGround && input.jump && this.jumpCd <= 0) {
        v[1] = C.jumpSpeed; s.jumped = true; this.jumpCd = C.jumpDelayMs;
        if (sp && !s.sneaking) { v[0] += sn * C.sprintJumpBoost; v[2] -= cs * C.sprintJumpBoost; }   // lompat lari: dorongan searah pandang (Java)
      }
      v[1] = Math.max(v[1] - C.gravity * dt, -C.terminalSpeed);
    }

    if (s.dead && s.voidDeath) { v[0] = v[1] = v[2] = 0; } // mati di void: berhenti di tempat, tidak terjun bebas sampai y minus
    const p = s.pos;
    const prevY = p[1]; // tinggi sebelum bergerak: tanah datar hanya menahan pemain yang datang dari ATAS permukaan
    const col = !spec && this.getCollider ? this.getCollider() : null; // spectator: tanpa tabrakan blok
    if (spec) {
      p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    } else if (col) {
      const wasFlying = s.flying;
      col.move(p, v, dt, s.sneaking && s.onGround && !s.flying); // dinding, lantai, langit-langit; jongkok di tanah = tidak jatuh dari tepi
      // Bed (Java BedBlock): jongkok = luka penuh tanpa pantulan; lain = luka x 0,5 dan pantul -vy x 0,66
      if (col.hitDown && col.landBouncy && !wasFlying && !s.dead && col.impact > C.bedBounceMin) {
        if (s.sneaking) { s.bedLand = 1; s.bedLandFx = 1; }
        else { v[1] = col.impact * C.bedBounce; s.bedLand = C.bedFallMul; s.bedLandFx = C.bedFallMul; s.bounced = true; }
      }
      if (col.hitDown) s.flying = false; // mendarat di blok = berhenti terbang
      if (col.hitUp && !s.flying) s.headBumped = true; // kepala menumbuk blok saat naik: dibaca ctx.vitals (exhaustion ekstra)
    } else {
      p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    }

    if (spec) {
      s.onGround = false; // tidak ada tanah: bisa menembus lantai dunia
    } else {
      const gy = this.getGround(p[0], p[1], p[2]);
      // Pemain yang sudah di bawah permukaan (lubang, void, mati di void) tidak ditarik naik ke tanah datar: ia terus jatuh bebas
      const aboveGround = prevY >= gy - EPS;
      if (aboveGround && p[1] <= gy) {
        p[1] = gy;
        if (v[1] < 0 || !s.flying) { v[1] = 0; s.flying = false; } // mendarat = berhenti terbang
      }
      s.onGround = !s.flying && ((aboveGround && p[1] <= gy + EPS) || (col !== null && col.supported(p)));
      if (s.bounced) { s.onGround = false; s.bounced = false; }   // memantul: langsung lepas dari bed, bukan berpijak
    }
    s.moving = len > 0;

    // Tinggi mata jongkok halus (setengah jalan tiap 50 ms); pose model berganti seketika seperti Java
    s.crouch = s.sneaking && !s.flying;
    const target = s.crouch ? 1 : 0;
    s.sneakAmt += (target - s.sneakAmt) * (1 - Math.pow(0.5, dtMs / 50));
    s.eye = C.eyeHeight - C.sneakEyeDrop * s.sneakAmt;
  }
}
