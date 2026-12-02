import { WorldConfig as W } from "./config.js";
import { BlockTypes } from "./block-types.js";
import { raycast, lookDir } from "./raycast.js";
import { OFFHAND } from "../inventory/inventory.js";
import { SurvivalConfig as S } from "../survival/config.js";
import { BlockBreak } from "../survival/block-break.js";
import { GameClock } from "../../core/clock/game-clock.js";
import { BED_HEIGHT, BED_BASE_Y, DX, DZ } from "../bed/bed-config.js";
import { placeStair } from "../stairs/stair-place.js";

const hit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dist: 0 };
const dir = [0, 0, 0];

const EGG_COOLDOWN_MS = 250;   // jeda minimal antar pemakaian spawn egg
const HALF = 0.3, HEIGHT = 1.8; // kotak pemain (sama dengan BlockCollision)

// Membidik blok dari tengah layar: TAP = pasang blok terpilih di sisi yang dibidik, TAHAN = hancurkan.
// Creative: beruntun tiap breakRepeatMs. Survival: butuh waktu sesuai kekerasan blok + retakan (BlockBreak, this.mining).
// Blok yang hancur jatuh sebagai item (ItemDrops) dan dipungut lagi.
export class BlockInteraction {
  constructor(ctx, grid, particles, drops, chests = null, doors = null, partial = null, models = null, beds = null, stairs = null) {
    this.ctx = ctx;
    this.stairs = stairs;  // StairStore atau null (tangga tidak dimuat)
    this.chests = chests;  // ChestStore atau null (chest tidak dimuat)
    this.beds = beds;      // BedStore atau null (bed tidak dimuat)
    this.models = models;  // ModelBlockStore (blok bentuk model) atau null
    this.doors = doors;    // DoorStore atau null (pintu tidak dimuat)
    this.partial = partial; // (id, x, y, z, box) -> true bila blok lebih kecil dari satu sel (bidikan memakai kotaknya)
    this.click = [0, 0, 0]; // titik klik di dunia (menentukan engsel pintu)
    this.grid = grid;
    this.particles = particles;
    this.drops = drops;
    this.target = null;    // { x, y, z, ... } atau null
    this.cooldown = 0;
    this.eggCd = 0;        // jeda antar pemakaian spawn egg (ms)
    this.mining = new BlockBreak();   // progres hancur Survival; stage >= 0 = retakan digambar CrackOverlay
    this.mobAim = null;    // mob yang sedang dibidik dan lebih dekat dari blok (null = bukan mob); dibaca layer blocks (outline)
  }

  // Tidak membidik apa pun (layar terbuka, Free Cam, mati, spectator): hentikan tahan, retakan, dan sorotan mob
  idle() {
    this.mining.reset();
    this.mobAim = null;
    this.ctx.player.aimEntity = false;
  }

  // True bila item di tangan utama adalah item murni (blockstate properties.item_only): tidak bisa dipasang, tidak menghancurkan blok
  heldItemOnly() {
    const d = BlockTypes.get(this.ctx.inventory.selectedBlock());
    return !!(d && d.properties.item_only);
  }

  // Mob yang dibidik dan lebih dekat dari blok (pick dari MobStore), atau null. Dipanggil setelah aim() (dir dan hit terisi).
  aimMob(aimed, survival) {
    const mobs = this.ctx.mobs;
    if (!mobs) return null;
    const p = this.ctx.player, reach = survival ? S.reach : W.reach;
    return mobs.pick(p.pos[0], p.pos[1] + p.eye, p.pos[2], dir, aimed ? hit.dist : reach);
  }

  // Spawn egg di tangan (blockstate properties.spawn_egg = id mob): di ayam dewasa sejenis muncul anaknya, di blok yang dibidik muncul mob dewasa.
  // Survival: egg berkurang satu. pick = mob yang dibidik (atau null). true = dipakai.
  useSpawnEgg(aimed, pick) {
    const inv = this.ctx.inventory, mobs = this.ctx.mobs, d = BlockTypes.get(inv.selectedBlock()), kind = d && d.properties.spawn_egg;
    if (!kind || !mobs || this.eggCd > 0) return false;
    const p = this.ctx.player;
    const at = aimed ? [hit.x + hit.nx + 0.5, hit.y + (hit.ny > 0 ? 1 : hit.ny < 0 ? -0.8 : 0), hit.z + hit.nz + 0.5] : null;
    if (!mobs.useEgg(kind, pick && pick.mob, at)) return false;
    this.eggCd = EGG_COOLDOWN_MS;
    if (p.survival) inv.take(inv.selected, 1);
    return true;
  }

  // Sinar dari mata pemain searah pandangan (di orang ke-3 pun tetap dari mata, seperti Minecraft)
  aim() {
    const c = this.ctx, p = c.player;
    lookDir(dir, c.camera.yaw, c.camera.pitch);
    this.target = raycast(this.grid, p.pos[0], p.pos[1] + p.eye, p.pos[2], dir[0], dir[1], dir[2], p.survival ? S.reach : W.reach, hit, this.partial);
    return this.target;
  }

  update(dtMs) {
    const a = this.ctx.action;
    if (this.ctx.screens && this.ctx.screens.has("container")) { this.idle(); return; } // layar chest terbuka: dunia tidak dibidik/dipasangi
    this.cooldown = Math.max(0, this.cooldown - dtMs);
    this.mining.tick(dtMs);
    const survival = this.ctx.player.survival;
    const tap = a.peekAttack();   // tidak dikonsumsi: animasi ayun tetap memakainya
    const hold = a.isMining();
    const aimed = !!this.aim();
    this.eggCd = Math.max(0, this.eggCd - dtMs);
    const pick = this.aimMob(aimed, survival);   // mob di depan blok: target pukulan (dan spawn egg)
    this.ctx.player.aimEntity = !!pick;
    if (tap && this.useSpawnEgg(aimed, pick)) { this.ctx.player.aimBlock = false; return; }   // spawn egg (item murni): memunculkan mob / anak ayam, tidak memukul
    if (pick) {   // mob di depan: tap atau tahan = pukul (cooldown 250 ms); blok di belakangnya tidak dipasang/dihancurkan
      this.mobAim = pick.mob;
      this.mining.reset();
      this.ctx.player.aimBlock = true;   // tahan tetap mengayun seperti menghancurkan blok
      if (tap || hold) this.ctx.mobs.attack(pick);
      return;
    }
    this.mobAim = null;
    if (this.heldItemOnly()) { this.mining.reset(); this.ctx.player.aimBlock = false; return; }   // item murni (mis. Orbital Railgun): dipakai mod, bukan blok
    this.ctx.player.aimBlock = aimed;   // dibaca PlayerRenderer: tahan menghancurkan hanya mengayun bila ada blok yang dibidik
    if (!aimed || !hold || !survival) this.mining.reset();   // lepas tahan / pindah target / bukan Survival: retakan hilang
    if (!aimed) {
      if (tap) this.ctx.player.attackAt = GameClock.now;   // tap ke udara kosong = serangan meleset: cooldown mulai (Attack Indicator)
      return;
    }
    if (hold) {
      if (survival) this.surviveBreak(dtMs);
      else if (this.cooldown <= 0) {
        this.breakBlock(hit.x, hit.y, hit.z);
        this.cooldown = W.breakRepeatMs;
      }
    } else if (tap) {
      if (this.useBlock(hit.x, hit.y, hit.z)) return; // chest: buka container, pintu: buka/tutup (jongkok = tetap memasang blok, seperti Minecraft)
      const pp = this.ctx.player.pos, eye = pp[1] + this.ctx.player.eye;
      this.click[0] = pp[0] + dir[0] * hit.dist; this.click[1] = eye + dir[1] * hit.dist; this.click[2] = pp[2] + dir[2] * hit.dist;
      this.placeBlock(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz, hit.nx, hit.nz);
    }
  }

  // Survival: tahan = progres hancur naik sesuai kekerasan (properties.hardness); pecah bila penuh, lalu exhaustion kecil
  surviveBreak(dtMs) {
    const def = BlockTypes.get(this.grid.get(hit.x, hit.y, hit.z));
    if (!def) return;
    const h = def.properties.hardness;
    if (this.mining.step(dtMs, hit.x, hit.y, hit.z, typeof h === "number" ? h : 1, this.ctx.player.onGround, !!def.properties.requires_tool)) {
      this.breakBlock(hit.x, hit.y, hit.z);
      this.ctx.vitals.exhaust(S.exhaustion.breakBlock);
    }
  }

  // Klik-pakai pada blok yang dibidik. true = ditangani (jangan memasang blok).
  useBlock(x, y, z) {
    if ((!this.chests && !this.doors && !this.beds) || this.ctx.move.sneak || this.ctx.player.sneaking) return false;
    const kind = BlockTypes.entityOf(this.grid.get(x, y, z));
    if (kind === "bed" && this.beds) return !!this.ctx.sleep && this.ctx.sleep.use(x, y, z);   // tidur / set respawn / pesan title bar
    if (kind === "door" && this.doors) {
      const d = this.doors.at(x, y, z);
      if (!d) return false;
      this.doors.toggle(d);
      return true;
    }
    if (kind !== "chest" || !this.chests) return false;
    const c = this.chests.at(x, y, z);
    if (!c) return false;
    if (this.chests.blocked(c)) { this.ctx.chat.system("Chest is obstructed", "gray"); return true; }
    this.ctx.screens.push("container", { x, y, z });
    return true;
  }

  // Arah pandang pemain 0..3 (U/T/S/B) dari yaw kamera: yaw 0 = menghadap utara (-z), bertambah searah jarum jam
  lookDir4() {
    return ((Math.round(this.ctx.camera.yaw / (Math.PI / 2)) % 4) + 4) % 4;
  }

  // Memasang blok slot terpilih di sel (x, y, z) bila kosong, di dalam dunia, dan tidak menimpa pemain.
  // (nx, nz) = normal sisi yang diklik; dipakai chest untuk menyambung jadi double chest.
  placeBlock(x, y, z, nx = 0, nz = 0) {
    const inv = this.ctx.inventory;
    let slot = inv.selected, id = inv.selectedBlock();
    if (id === 0) { slot = OFFHAND; id = inv.offhandBlock(); }   // tangan kanan kosong, tangan kiri membawa blok: pasang dari tangan kiri
    if (id === 0 || !this.grid.inRange(x, y, z) || this.grid.isSolid(x, y, z)) return;
    const idef = BlockTypes.get(id);
    if (idef && idef.properties.item_only) return;   // item murni tidak bisa dipasang
    const p = this.ctx.player.pos;
    if (this.doors && BlockTypes.entityOf(id) === "door") { this.placeDoor(x, y, z, id, slot); return; }
    if (this.beds && BlockTypes.entityOf(id) === "bed") { this.placeBed(x, y, z, id, slot); return; }
    if (this.stairs && BlockTypes.entityOf(id) === "stairs") { placeStair(this, x, y, z, id, slot, this.click[1] - hit.y, hit.ny); return; }   // half dari titik klik
    if (p[0] - HALF < x + 1 && p[0] + HALF > x && p[2] - HALF < z + 1 && p[2] + HALF > z &&
        p[1] < y + 1 && p[1] + HEIGHT > y) return;
    const chest = this.chests && BlockTypes.entityOf(id) === "chest";
    const plan = chest ? this.chests.plan(x, y, z, this.lookDir4(), this.ctx.move.sneak || this.ctx.player.sneaking, nx, nz) : null;
    this.grid.set(x, y, z, id);   // onChange ChestStore membuat datanya; arah + sambungan diatur setelahnya
    if (plan) this.chests.place(x, y, z, plan);
    if (this.models && this.models.isModel(id)) this.models.place(x, y, z, (this.lookDir4() + 2) & 3);   // model menghadap pemain (depan = utara pada model Blockbench)
    inv.take(slot, 1);
    if (slot === OFFHAND) this.ctx.player.swingOffQueued = true;   // lengan kiri yang mengayun, bukan kanan
  }

  // Bed dua sel: foot di sel yang dibidik, head di sel searah pandang pemain; kedua sel harus kosong dan di dalam dunia (BedBlock.getStateForPlacement).
  // Kotak bed (setinggi 9/16) tidak boleh menimpa pemain.
  placeBed(x, y, z, id, slot) {
    const f = this.lookDir4(), hx = x + DX[f], hz = z + DZ[f], g = this.grid, inv = this.ctx.inventory, p = this.ctx.player.pos;
    if (!g.inRange(hx, y, hz) || g.get(hx, y, hz) !== 0) return;
    for (const [cx, cz] of [[x, z], [hx, hz]]) {
      if (p[0] - HALF < cx + 1 && p[0] + HALF > cx && p[2] - HALF < cz + 1 && p[2] + HALF > cz && p[1] < y + BED_HEIGHT && p[1] + HEIGHT > y + BED_BASE_Y) return;
    }
    this.beds.place(x, y, z, f, id);
    inv.take(slot, 1);
    if (slot === OFFHAND) this.ctx.player.swingOffQueued = true;
  }

  // Pintu dua sel: butuh penyangga di bawah dan sel atas kosong; facing = arah pandang, engsel dari sekitar + titik klik (Java).
  // Daun yang tertutup tidak boleh menimpa pemain (kotak daun, bukan seluruh sel).
  placeDoor(x, y, z, id, slot) {
    const D = this.doors, inv = this.ctx.inventory, p = this.ctx.player.pos;
    if (!D.canPlace(x, y, z)) return;
    const plan = D.plan(x, y, z, this.lookDir4(), this.click[0], this.click[2]), b = D.planBox(plan, this.box || (this.box = [0, 0, 0, 0, 0, 0]));
    if (p[0] - HALF < x + b[3] && p[0] + HALF > x + b[0] && p[2] - HALF < z + b[5] && p[2] + HALF > z + b[2] &&
        p[1] < y + 2 && p[1] + HEIGHT > y) return;
    this.grid.set(x, y, z, id);   // onChange DoorStore membuat kedua separuh; facing + engsel diatur setelahnya
    D.place(x, y, z, plan);
    inv.take(slot, 1);
    if (slot === OFFHAND) this.ctx.player.swingOffQueued = true;
  }

  breakBlock(x, y, z) {
    const id = this.grid.get(x, y, z);
    if (id === 0) return;
    if (this.doors && BlockTypes.entityOf(id) === "door") { // kedua separuh hilang, satu item jatuh dari separuh bawah
      const low = this.doors.breakAt(x, y, z);
      if (low) {
        this.particles.burst(low.x, low.y, low.z, id);
        this.particles.burst(low.x, low.y + 1, low.z, id);
        this.drops.spawn(low.x, low.y, low.z, BlockTypes.dropOf(id), 1);
      }
      return;
    }
    if (this.beds && BlockTypes.entityOf(id) === "bed") {   // kedua bagian hilang, satu item jatuh
      const c = this.beds.at(x, y, z), p = c ? this.beds.partnerOf(c) : null;
      this.grid.set(x, y, z, 0);
      this.particles.burst(x, y, z, id);
      if (p) { this.grid.set(p.x, p.y, p.z, 0); this.particles.burst(p.x, p.y, p.z, id); }
      this.drops.spawn(x, y, z, BlockTypes.dropOf(id), 1);
      return;
    }
    let contents = null;
    if (this.chests && BlockTypes.entityOf(id) === "chest") { // isi chest diambil sebelum datanya hilang
      const c = this.chests.at(x, y, z);
      if (c) contents = this.chests.takeContents(c);
    }
    this.grid.set(x, y, z, 0);
    this.particles.burst(x, y, z, id);
    if (contents) for (const [iid, n] of contents) this.drops.spawn(x, y, z, iid, n);   // jatuh setelah chest hilang, jadi tidak muncul di dalam blok
    this.drops.spawn(x, y, z, BlockTypes.dropOf(id), 1); // jatuh sebagai item, bukan langsung masuk hotbar
  }
}
