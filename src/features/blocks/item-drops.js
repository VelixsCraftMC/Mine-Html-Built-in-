import { Mat4 } from "../../core/math/mat4.js";
import { itemMeshFor, drawItemMesh, disposeItemMesh } from "./entity-item-mesh.js";
import { WorldConfig as W } from "./config.js";
import { BlockLight } from "./block-light.js";
import { sphereVisible } from "./chunk-cull.js";
import { Display, normalizeSlot } from "../../render/display.js";
import { pushOutOfBlocks } from "./item-unstick.js";

const R = 0.125;               // setengah sisi item (kubus 0,25 blok seperti Minecraft)
const SCALE = 0.25;
const CUBE_SCALE = 1.25;       // pembesar tampilan blok kubus biasa yang jatuh (0,25 blok Java agak kecil di layar HP). Hitbox fisika tetap R.
const SPRITE_SCALE = 1.8;      // pembesar item datar (pintu): tipis dan lebih kecil dari kubus penuh, jadi dibuat lebih besar. Chest memakai CUBE_SCALE.
const GRAVITY = 16;            // blok/detik^2
const EPS = 1e-4;
const MAX_DT = 0.05;
const MAX_STEP = 0.2;          // gerak maksimum per sub-langkah (blok) < sisi kubus 0,25: item yang jatuh cepat tidak bisa menembus lantai
const SPAWN_JITTER = 0.25;     // muncul acak +-0,25 dari pusat blok (Minecraft: Mth.nextDouble(-0.25, 0.25))
const MIN_Y = -64;             // jatuh sedalam ini = dihapus
const MAX_STACK = 64;
const MERGE_XZ = 0.75, MERGE_Y = 0.25; // item sejenis menyatu bila selisih pusat lebih kecil dari ini (kotak 0,5 x 0,25 x 0,5 di sekitar item)
// Geseran kubus ke-2..5 dalam tumpukan: kecil dan tetap per item (seperti Minecraft: +-0,15 * 0,5 = 0,075 blok di tiap sumbu),
// jadi kubus saling menumpuk rapat. Geseran dihitung di ruang yang ikut berputar, sehingga seluruh kelompok berputar bersama.
const SPREAD = 0.075;
const frac = x => x - Math.floor(x);
const jitter = (seed, n, axis) => (frac(Math.sin(seed * 12.9898 + n * 78.233 + axis * 37.719) * 43758.5453) * 2 - 1) * SPREAD;
const REST_SPEED = 0.03;       // item di tanah yang lebih pelan dari ini (blok/detik) "tidur": fisikanya dilewati sampai ada blok di dekatnya berubah
const WAKE_XZ = 2, WAKE_Y = 3; // blok yang berubah sedekat ini membangunkan item yang tidur
const CULL_R = 0.6;            // jari-jari bola uji kerucut pandang (kubus item + goyangan + tumpukan)
const MERGE_EVERY = 0.5;       // detik antar pemeriksaan penyatuan per item
const TOSS_SPEED = 5;          // kecepatan item yang dilempar pemain (blok/detik)
const TOSS_LIFT = 1.5;         // dorongan ke atas tambahan
const TOSS_DELAY_TICKS = 40;   // jeda pungut item buangan (Minecraft: 40 tick) supaya tidak langsung terpungut lagi

// Item yang jatuh saat blok hancur (ala Minecraft): muncul dari blok, terpental kecil, jatuh dengan gravitasi,
// berputar + naik-turun pelan, lalu tersedot dan masuk hotbar saat pemain mendekat (setelah jeda singkat).
export class ItemDrops {
  constructor(gl, res, grid, inventory, light, chunks) {
    this.gl = gl;
    this.res = res;
    this.grid = grid;
    this.inv = inventory;
    this.light = light;
    this.chunks = chunks;   // ChunkManager: inSimulation(cx, cz) menentukan item mana yang bergerak dan terlihat
    this.simCount = 0;      // jumlah item dalam jarak simulasi (F3)
    this.acc = 0;           // sisa waktu (ms) menuju tick game berikutnya: umur, jeda pungut, dan despawn dihitung per tick (50 ms) seperti Java
    this.items = [];
    this.meshes = new Map(); // numId -> mesh kubus
    this.m = Mat4.create();
    this.base = Mat4.create();
    this.v = [0, 0, 0];
    this.tv = [0, 0, 0];   // vektor sementara transform ground
    this.hit = [0, 0];     // [permukaan atas, bawah] bentuk yang ditumbuk (grid.overlapsBox)
    this.lastLight = -1;    // kecerahan terakhir yang dikirim ke shader (uniform sama tidak dikirim ulang)
    grid.onChange((x, y, z) => this.wake(x, y, z));
  }

  // Blok di (x, y, z) berubah: item tidur di dekatnya harus menghitung fisika lagi (mis. tanah di bawahnya hilang)
  wake(x, y, z) {
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.rest && Math.abs(it.x - x - 0.5) < WAKE_XZ && Math.abs(it.z - z - 0.5) < WAKE_XZ && Math.abs(it.y - y - 0.5) < WAKE_Y) it.rest = false;
    }
  }

  // Menjatuhkan item id (numId) dari blok di (bx, by, bz) yang baru hancur
  spawn(bx, by, bz, id, count = 1) {
    if (!id) return;
    if (this.items.length >= W.maxDrops) this.items.shift();
    const j = () => (Math.random() * 2 - 1) * SPAWN_JITTER;
    this.items.push({
      id, n: count,
      x: bx + 0.5 + j(), y: by + 0.5 + j(), z: bz + 0.5 + j(),
      vx: (Math.random() - 0.5) * 2, vy: 4, vz: (Math.random() - 0.5) * 2, // sama seperti Minecraft (+-0,1 dan 0,2 per tick)
      age: 0, ticks: 0, delayT: Math.round(W.pickupDelayMs / W.tickMs), bob: Math.random() * Math.PI * 2,
      ground: false, rest: false, vis: true, fly: false, scale: 1, mergeT: 0, dead: false, sim: true
    });
  }

  // Item yang dibuang pemain dari inventory: muncul di (x, y, z), melesat searah dir (vektor satuan), jeda pungut lebih lama
  toss(x, y, z, dir, id, count = 1) {
    if (!id || count <= 0) return;
    if (this.items.length >= W.maxDrops) this.items.shift();
    this.items.push({
      id, n: count, x, y, z,
      vx: dir[0] * TOSS_SPEED, vy: dir[1] * TOSS_SPEED + TOSS_LIFT, vz: dir[2] * TOSS_SPEED,
      age: 0, ticks: 0, delayT: TOSS_DELAY_TICKS, bob: Math.random() * Math.PI * 2,
      ground: false, rest: false, vis: true, fly: false, scale: 1, mergeT: 0, dead: false, sim: true
    });
  }

  // Apakah kubus item (setengah sisi R) di (x, y, z) menembus blok padat?
  overlaps(x, y, z, hit = null) {
    return this.grid.overlapsBox(x - R, y - R, z - R, x + R, y + R, z + R, hit);   // bentuk asli blok (pintu terbuka, chest), bukan sel penuh
  }

  // Satu sub-langkah sepanjang sumbu a; false bila tertahan blok (item berhenti di sumbu itu)
  stepAxis(it, a, d) {
    const k = a === 0 ? "x" : a === 1 ? "y" : "z";
    const old = it[k], h = this.hit;
    it[k] += d;
    if (!this.overlaps(it.x, it.y, it.z, h)) { if (a === 1) it.ground = false; return true; }
    if (a === 1) {
      if (d < 0) { it.y = h[0] + R + EPS; it.ground = true; }   // mendarat di permukaan atas bentuk yang ditumbuk
      else { it.y = h[1] - R - EPS; }
    } else {
      it[k] = old;
    }
    it["v" + k] = 0;
    return false;
  }

  // Gerak d sepanjang sumbu a dalam sub-langkah <= MAX_STEP supaya tidak melompati blok tipis saat jatuh/melesat cepat
  moveAxis(it, a, d) {
    if (d === 0) return;
    const n = Math.ceil(Math.abs(d) / MAX_STEP), s = d / n;
    for (let i = 0; i < n; i++) if (!this.stepAxis(it, a, s)) return;
  }

  physics(it, dt) {
    if (pushOutOfBlocks(this, it, dt)) return;   // terkubur: didorong keluar ke sisi bebas terdekat, tanpa gravitasi
    it.vy -= GRAVITY * dt;
    it.vy *= Math.pow(0.98, dt * 20);
    this.moveAxis(it, 1, it.vy * dt);
    this.moveAxis(it, 0, it.vx * dt);
    this.moveAxis(it, 2, it.vz * dt);
    const f = Math.pow(it.ground ? 0.588 : 0.98, dt * 20); // gesekan tanah 0,6 * 0,98 per tick
    it.vx *= f; it.vz *= f;
  }

  // Pemain cukup dekat (kotak pemain diperbesar 1 blok mendatar, 0,5 vertikal seperti Minecraft)?
  inRange(it, p) {
    const dx = Math.abs(it.x - p.pos[0]), dz = Math.abs(it.z - p.pos[2]);
    return dx < 1.3 + R && dz < 1.3 + R && it.y > p.pos[1] - 0.5 - R && it.y < p.pos[1] + 1.8 + 0.5 + R;
  }

  // Despawn ala Minecraft Java (wiki): umur item bertambah 1 per tick game (50 ms) hanya selama berada di chunk yang disimulasikan,
  // dan item hilang saat umurnya mencapai W.itemLifespanTicks (6000 tick = 5 menit). Umur tidak ikut melambat saat frame lambat.
  // Item di luar jarak simulasi membeku: tidak menua, tidak jatuh, tidak dipungut.
  update(dtMs, player) {
    const dt = Math.min(dtMs / 1000, MAX_DT), items = this.items;
    this.acc = Math.min(this.acc + dtMs, W.tickMs * W.maxTicksPerFrame);
    let ticks = 0;
    while (this.acc >= W.tickMs) { this.acc -= W.tickMs; ticks++; }
    let sim = 0;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.sim = this.chunks.inSimulation(Math.floor(it.x) >> 4, Math.floor(it.z) >> 4);
      if (!it.sim) continue;
      sim++;
      it.age += dt;   // hanya untuk animasi putar + naik-turun
      if (it.mergeT > 0) it.mergeT -= dt;
      if (ticks > 0) {
        it.ticks += ticks;
        if (it.delayT > 0) it.delayT = Math.max(0, it.delayT - ticks);
      }
      if (it.ticks >= W.itemLifespanTicks || it.y < MIN_Y) { items.splice(i, 1); continue; }
      if (it.fly) {
        if (this.collect(it, player, dt)) items.splice(i, 1);
        continue;
      }
      if (!it.rest) {
        this.physics(it, dt);
        if (it.ground && Math.abs(it.vx) < REST_SPEED && Math.abs(it.vz) < REST_SPEED && Math.abs(it.vy) < REST_SPEED) it.rest = true;   // sudah diam di tanah: tidur
      }
      if (!player.spectator && it.delayT <= 0 && this.inRange(it, player) && this.inv.canAdd(it.id)) it.fly = true;
    }
    this.simCount = sim;
    this.mergePass();
  }

  // Item sejenis yang berdekatan menyatu jadi satu tumpukan (aturan Minecraft): hanya bila jumlah gabungan <= 64;
  // tumpukan yang lebih kecil masuk ke yang lebih besar, timer hilang mengikuti yang lebih baru, jeda pungut yang lebih lama.
  mergePass() {
    const items = this.items;
    let removed = false;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (a.dead || a.fly || !a.sim || a.mergeT > 0) continue;
      a.mergeT = MERGE_EVERY;
      for (let j = 0; j < items.length; j++) {
        const b = items[j];
        if (j === i || b.dead || b.fly || !b.sim || b.id !== a.id || a.n + b.n > MAX_STACK) continue;
        if (Math.abs(a.x - b.x) >= MERGE_XZ || Math.abs(a.z - b.z) >= MERGE_XZ || Math.abs(a.y - b.y) >= MERGE_Y) continue;
        const keep = a.n >= b.n ? a : b, gone = keep === a ? b : a;
        keep.n += gone.n;
        keep.ticks = Math.min(keep.ticks, gone.ticks);   // umur mengikuti yang lebih muda (aturan Minecraft)
        keep.delayT = Math.max(keep.delayT, gone.delayT);
        gone.dead = true;
        removed = true;
        if (gone === a) break; // a sudah masuk ke b; lanjut ke item berikutnya
      }
    }
    if (removed) this.items = items.filter(it => !it.dead);
  }

  // Terbang ke arah pemain; true bila sudah masuk hotbar
  collect(it, p, dt) {
    if (!this.inv.canAdd(it.id)) { it.fly = false; it.scale = 1; return false; } // hotbar penuh di tengah jalan
    const tx = p.pos[0], ty = p.pos[1] + 0.9, tz = p.pos[2];
    const k = Math.min(1, dt * 14);
    it.x += (tx - it.x) * k; it.y += (ty - it.y) * k; it.z += (tz - it.z) * k;
    const d = Math.hypot(tx - it.x, ty - it.y, tz - it.z);
    it.scale = Math.min(1, d / 0.9);
    if (d > 0.25) return false;
    const left = this.inv.add(it.id, it.n); // sisa yang tak muat tetap jadi item di tanah
    if (left <= 0) return true;
    it.n = left; it.fly = false; it.scale = 1;
    return false;
  }

  // Titik terbawah kubus item yang digambar (termasuk naik-turun pelan), dipakai bayangan di tanah
  feetY(it) {
    const bob = it.fly ? 0 : Math.sin(it.age * 2 + it.bob) * 0.05 + 0.1;
    return it.y + bob - R;
  }

  meshFor(id) {
    let mesh = this.meshes.get(id);
    if (mesh === undefined) {
      mesh = itemMeshFor(this.gl, this.res, id);   // model 3D blok entitas, atau kubus
      if (mesh) mesh.ground = ItemDrops.groundOf(mesh);
      this.meshes.set(id, mesh);
    }
    return mesh;
  }

  // Transform slot "ground" model (Blockbench) relatif terhadap nilai bawaan assets/render/index.json: selisih geser, putaran, rasio skala.
  // Bawaan = perilaku lama (kubus 0,25 blok), jadi model tanpa ground khusus tampak sama; null bila model tak punya slot ground.
  static groundOf(mesh) {
    const g = mesh.display && mesh.display.ground;
    if (!g) return null;
    const n = normalizeSlot(g), b = Display.base("ground");
    return { t: n.translation.map((v, i) => (v - b.translation[i]) / 16), r: n.rotation, rp: n.rotation_pivot,
      k: n.scale.map((v, i) => v / (b.scale[i] || 1)), sp: n.scale_pivot };
  }

  // Jumlah kubus yang digambar untuk satu tumpukan (seperti Minecraft: 1, 2, 3, 4, 5)
  static copies(n) {
    return n <= 1 ? 1 : n <= 16 ? 2 : n <= 32 ? 3 : n <= 48 ? 4 : 5;
  }

  // Tandai item yang ada di dalam kerucut pandang frame ini (it.vis). Item di luar layar tidak digambar dan tidak
  // dibuatkan bayangan. Dipanggil sekali per frame setelah terrain memperbarui kerucut (BlockWorldLayer.render).
  cull() {
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.vis = it.sim && sphereVisible(it.x, it.y, it.z, CULL_R);
    }
  }

  render(camera) {
    const items = this.items;
    if (items.length === 0) return;
    const gl = this.gl, m = this.m, v = this.v;
    this.res.use(camera);
    this.lastLight = -1;   // use() mengembalikan cahaya ke bawaan
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.vis) continue;
      const mesh = this.meshFor(it.id);
      if (!mesh) continue;
      const bob = it.fly ? 0 : Math.sin(it.age * 2 + it.bob) * 0.05 + 0.1; // naik-turun pelan
      const k = it.scale * (mesh.sprite ? SPRITE_SCALE : CUBE_SCALE), s = SCALE * k, c = ItemDrops.copies(it.n);
      // Item memakai cahaya sel tempatnya berada
      const lt = BlockLight.brightness(this.light.level(Math.floor(it.x), Math.floor(it.y), Math.floor(it.z)));
      if (lt !== this.lastLight) { this.res.setLight(lt); this.lastLight = lt; }
      v[0] = it.x; v[1] = it.y + bob - R + R * k; v[2] = it.z;   // dasar item tetap menempel di tanah walau digambar lebih besar
      Mat4.translate(this.base, camera.viewMatrix, v);
      Mat4.rotateY(this.base, this.base, it.age + it.bob);   // satu putaran untuk semua kubus: kelompok berputar bersama
      for (let n = 0; n < c; n++) {
        Mat4.copy(m, this.base);
        if (n > 0) {   // kubus pertama di poros; sisanya bergeser sedikit (tetap per item) dan ikut berputar
          v[0] = jitter(it.bob, n, 0) * k; v[1] = jitter(it.bob, n, 1) * k; v[2] = jitter(it.bob, n, 2) * k;
          Mat4.translate(m, m, v);
        }
        const gr = mesh.ground;
        if (gr) { Mat4.translate(m, m, gr.t); Display.rotate(Mat4, m, gr.r, gr.rp, 1, false, this.tv); }   // slot ground: geser + putar
        for (let q = 0; q < 12; q++) m[q] *= s;
        if (gr) Display.scale(Mat4, m, gr.k, gr.sp, false, this.tv);
        gl.uniformMatrix4fv(this.res.u.view, false, m);
        this.res.setNormal(camera, m);   // shading sisi menurut arah dunia saat item berputar
        drawItemMesh(gl, this.res, mesh);
      }
    }
    gl.bindVertexArray(null);
  }

  dispose() {
    this.meshes.forEach(mesh => disposeItemMesh(this.gl, mesh));
    this.meshes.clear();
    this.items.length = 0;
    this.gl = this.res = this.grid = this.inv = this.light = this.chunks = null;
  }
}
