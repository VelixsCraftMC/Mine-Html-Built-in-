import { Mat4 } from "../../core/math/mat4.js";
import { MoveConfig } from "./config.js";

// Data gerak pemain (tanpa logika). Dibaca kamera, renderer, dan gerbang aksi.
export class PlayerState {
  constructor() {
    this.pos = [0, 0, 0];      // posisi kaki (x, y, z)
    this.vel = [0, 0, 0];
    this.onGround = true;
    this.flying = false;
    this.sneaking = false;
    this.sprinting = false;
    this.crouch = false;       // pose jongkok (tidak aktif saat terbang, seperti Java)
    this.sneakAmt = 0;         // 0..1 halus, untuk pose jongkok dan tinggi mata
    this.moving = false;
    this.eye = MoveConfig.eyeHeight;
    this.walkDist = 0;         // jarak langkah (view bobbing)
    this.bobAmt = 0;
    this.gamemode = "creative"; // "survival" | "creative" | "spectator" (ubah lewat /gamemode atau features/movement/gamemode.js)
    this.spectator = false;    // spectator: terbang tembus blok, badan/tangan/hotbar tidak tampak
    this.survival = false;     // survival: tidak bisa terbang, darah/lapar/XP aktif (ctx.vitals), hancurkan blok butuh waktu
    this.noInventory = false;  // true = Survival Inventory belum tersedia: tombol inventory/E tidak membukanya (diatur ctx.vitals)
    this.canSprint = true;     // false = lapar terlalu rendah untuk lari (diatur ctx.vitals)
    this.jumped = false;       // true sekali saat melompat; dibaca ctx.vitals (exhaustion) lalu dihapus
    this.sleeping = false;     // berbaring di bed (diatur ctx.sleep): input mati, kamera terkunci, model berbaring
    this.sleepFacing = 0;      // arah bed (dari foot ke head, 0..3)
    this.sleepPos = null;      // [x, y, z] kaki model saat berbaring (pose orang ketiga)
    this.dead = false;         // mati: input dimatikan, model roboh (diatur DeathState)
    this.hurtTime = 0;         // sisa tick efek terluka (pecahan): kamera goyang + badan/tangan memerah (diatur ctx.vitals)
    this.bounced = false;      // internal fisika: true sekali saat memantul di bed
    this.bedLand = 0;          // pengali luka jatuh sekali pakai setelah mendarat di bed (0,5 = pantul, 1 = jongkok); dibaca ctx.vitals lalu dihapus
    this.bedLandFx = 0;        // sama, untuk pecahan pendaratan (FootParticles)
    this.headBumped = false;   // true sekali saat kepala menumbuk langit-langit; dibaca ctx.vitals (exhaustion) lalu dihapus
    this.voidDeath = false;    // mati karena void: badan berhenti di titik mati (tidak terus jatuh ke y minus selama layar kematian)
    this.swingOffQueued = false; // true = ayunkan lengan KIRI sekali (memasang blok dari offhand)
    this.aimBlock = true;      // true = crosshair membidik blok (diatur BlockInteraction tiap frame); tahan di udara kosong tidak mengayun
    this.attackAt = -1e9;      // GameClock.now saat serangan terakhir (tap ke udara kosong); dibaca Attack Indicator crosshair
    this.aimEntity = false;    // true = crosshair mengarah ke entitas yang bisa diserang (belum ada entitas; disiapkan untuk ikon pedang penuh)
    this.swingQueued = false;  // true = ayunkan lengan sekali (mis. membuang item dari inventory); dibaca PlayerRenderer
    this.deathTime = 0;        // tick sejak mati (pecahan)
    this.bob = Mat4.create();  // matriks view bobbing (ruang kamera)
  }
}
