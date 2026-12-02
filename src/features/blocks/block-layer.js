import { BlockGrid } from "./block-grid.js";
import { BlockCollision } from "./block-collision.js";
import { BlockLight } from "./block-light.js";
import { EntityShadows } from "./entity-shadow.js";
import { PerspectiveMode } from "../camera/camera.js";
import { BlockResources } from "./block-resources.js";
import { TerrainMesh } from "./terrain-mesh.js";
import { BlockParticles } from "./block-particles.js";
import { FootParticles } from "./foot-particles.js";
import { BlockOutline } from "./block-outline.js";
import { CrackOverlay } from "./crack-overlay.js";
import { BlockInteraction } from "./block-interaction.js";
import { HeldBlock } from "./held-block.js";
import { ItemDrops } from "./item-drops.js";
import { clipCameraDistance } from "./camera-clip.js";
import { BlockTypes } from "./block-types.js";
import { FlatGenerator } from "./world-gen.js";
import { ChunkManager } from "./chunk-manager.js";
import { GrassSpread } from "./grass-spread.js";
import { WorldConfig as W } from "./config.js";
import { isRemoved } from "../death/death-math.js";
import { ChestStore } from "../chest/chest-store.js";
import { DoorStore } from "../door/door-store.js";
import { DoorRenderer } from "../door/door-renderer.js";
import { BedStore } from "../bed/bed-store.js";
import { BedRenderer } from "../bed/bed-renderer.js";
import { StairStore } from "../stairs/stair-store.js";
import { StairRenderer } from "../stairs/stair-renderer.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { SunShadow } from "./sun-shadow.js";
import { ChestRenderer } from "../chest/chest-renderer.js";
import { ModelBlockStore } from "../../render/model-store.js";
import { ModelBlockRenderer } from "../../render/model-renderer.js";

// Dunia blok flat tanpa batas: chunk digenerasi di sekitar pemain (ChunkManager), tabrakan pemain, bidik + hancurkan,
// partikel, dan outline. Menggantikan tanah datar bawaan; tabrakan dipasang ke world.setCollider.
export class BlockWorldLayer {
  constructor(ctx) {
    this.ctx = ctx;
    const gl = ctx.glContext.getGL();
    this.grid = new BlockGrid(new FlatGenerator(BlockTypes.idOf("dirt"), BlockTypes.idOf("grass_block"), BlockTypes.idOf("bedrock")));
    ctx.world.removeGround("flat");
    // Chest: data + renderer hanya aktif bila blok "chest" dan model/teksturnya berhasil dimuat
    const chestId = BlockTypes.idOf("chest"), chestDef = BlockTypes.get(chestId);
    const hasChest = chestId !== 0 && !!chestDef.entityData;
    this.chests = hasChest ? new ChestStore(this.grid, chestId) : null;
    ctx.chests = this.chests;
    // Pintu: dua sel per pintu (state facing/half/hinge/open di DoorStore); bentuknya menyesuaikan state, jadi bagian sel yang kosong bisa dilewati
    const doorId = BlockTypes.idOf("oak_door"), doorDef = BlockTypes.get(doorId);
    const hasDoor = doorId !== 0 && !!doorDef.entityData;
    this.doors = hasDoor ? new DoorStore(this.grid, doorId) : null;
    ctx.doors = this.doors;
    // Blok bentuk "model" Blockbench (render: "model", src/render): data arah hadap + renderer generik, aktif bila ada blok semacam itu
    const modelDefs = BlockTypes.modelBlocks();
    this.models = modelDefs.size ? new ModelBlockStore(this.grid, modelDefs) : null;
    ctx.models = this.models;
    // Bed: dua sel per bed (foot + head), data arah di BedStore; tidak ada ambient occlusion / bayangan matahari seperti chest (digambar renderer sendiri)
    const hasBed = BlockTypes.defs.some(d => d && d.properties.entity === "bed" && d.entityData);
    this.beds = hasBed ? new BedStore(this.grid) : null;
    ctx.beds = this.beds;
    // Stairs: arah naik + half di StairStore, bentuk sudut dari tetangga; digambar StairRenderer dari stairs.geo.json
    const stairDef = BlockTypes.defs.find(d => d && d.properties.entity === "stairs" && d.entityData);
    this.stairs = stairDef ? new StairStore(this.grid) : null;
    ctx.stairs = this.stairs;
    if (ctx.sleep) ctx.sleep.attach(this.grid, this.beds);
    // Blok yang lebih kecil dari satu sel (chest, pintu, model): kotak mutlaknya untuk tabrakan, bidikan, outline, dan retakan
    // probe (opsional, dari tabrakan / bidikan) = b => jarak kotak b yang kena atau -1: dipakai blok berkotak banyak (tangga) memilih kotaknya
    const partial = (id, x, y, z, box, probe) => (this.chests !== null && id === chestId && this.chests.boxAt(x, y, z, box)) ||
      (this.doors !== null && id === doorId && this.doors.boxAt(x, y, z, box)) ||
      (this.beds !== null && this.beds.isBed[id] === 1 && this.beds.boxAt(x, y, z, box)) ||
      (this.models !== null && this.models.isModel(id) && this.models.boxAt(x, y, z, box)) ||
      (this.stairs !== null && this.stairs.isStair[id] === 1 && this.stairs.boxAt(x, y, z, box, probe));
    this.partial = partial;
    this.grid.shape = partial;   // item jatuh, partikel, kamera bebas: tabrakan memakai bentuk asli blok kecil (pintu terbuka, chest), bukan sel penuh
    this.shapeTmp = [0, 0, 0, 0, 0, 0];
    ctx.world.setCollider(new BlockCollision(this.grid, partial, this.beds ? this.beds.isBed : null));
    this.res = new BlockResources(gl, ctx.time);
    this.light = new BlockLight(this.grid); // cahaya langit per sel; dibuat sebelum chunk pertama
    this.terrain = new TerrainMesh(gl, this.grid, this.res, this.light);
    this.sunShadow = new SunShadow(gl, this.res, this.terrain);   // shadow map untuk pack shader yang memintanya (Miniature)
    this.chunks = new ChunkManager(this.grid, this.terrain);
    this.spread = new GrassSpread(this.grid, this.light, this.chunks, { grass: BlockTypes.idOf("grass_block"), dirt: BlockTypes.idOf("dirt"), opaque: BlockTypes.opaque });
    this.particles = new BlockParticles(gl, this.res, this.grid, this.light);
    this.foot = new FootParticles(ctx, this.grid, this.particles);   // pecahan di kaki: lari + mendarat dari ketinggian
    this.shadows = new EntityShadows(gl, this.grid, this.light);
    this.entityShadows = true;   // Video Settings > Entity Shadows
    this.outline = new BlockOutline(gl);
    this.crack = new CrackOverlay(gl);   // retakan blok yang sedang dihancurkan (Survival)
    this.drops = new ItemDrops(gl, this.res, this.grid, ctx.inventory, this.light, this.chunks);
    this.doorRender = hasDoor ? new DoorRenderer(gl, this.res, this.doors, this.light, doorDef.entityData) : null;
    if (this.doors) this.doors.onBroken = (x, y, z) => { this.particles.burst(x, y, z, doorId); this.particles.burst(x, y + 1, z, doorId); this.drops.spawn(x, y, z, BlockTypes.dropOf(doorId), 1); };
    this.chestRender = hasChest ? new ChestRenderer(gl, this.res, this.chests, this.light, chestDef.entityData) : null;
    this.bedRender = this.beds ? new BedRenderer(gl, this.res, this.beds, this.light) : null;
    this.modelRender = this.models ? new ModelBlockRenderer(gl, this.res, this.models, this.light) : null;
    this.stairRender = stairDef ? new StairRenderer(gl, this.res, this.stairs, this.light, stairDef.entityData) : null;
    this.interaction = new BlockInteraction(ctx, this.grid, this.particles, this.drops, this.chests, this.doors, partial, this.models, this.beds, this.stairs);
    this.held = new HeldBlock(gl, this.res, ctx.inventory); // dipakai PlayerRenderer untuk tangan orang pertama
    this.heldOff = new HeldBlock(gl, this.res, ctx.inventory, -1); // tangan kiri (offhand)
    this.entityLight = 1;
    // Kamera orang ketiga (depan/belakang) dipendekkan bila terhalang blok
    ctx.camera.setClip((ex, ey, ez, dx, dy, dz, dist) => clipCameraDistance(this.grid, ex, ey, ez, dx, dy, dz, dist, partial));
  }

  update(dtMs, ctx) {
    if (this.chests) this.chests.update(dtMs); // animasi tutup chest
    if (ctx.sleep) ctx.sleep.update(dtMs);      // tidur: hitung 100 tick, lewati malam, layar gelap
    const fc = ctx.freecam;
    this.chunks.update(ctx.player, fc ? fc.focus() : null); // generasi + buang chunk dulu, baru yang lain membaca dunia (Free Cam: juga di sekitar kamera)
    if (!ctx.player.dead && !ctx.player.spectator && !ctx.player.sleeping && !(fc && fc.driving())) this.interaction.update(dtMs); // mati/spectator/Free Cam bebas: tidak bisa memasang/menghancurkan
    else this.interaction.idle();
    this.spread.update(dtMs);   // random tick: grass mati bila tertutup, menjalar ke dirt
    this.foot.update(dtMs);     // munculkan pecahan lari/mendarat dulu, lalu semua pecahan digerakkan
    this.particles.update(dtMs);
    this.drops.update(dtMs, ctx.player);
    const p = ctx.player;
    this.held.lightLevel = this.light.level(Math.floor(p.pos[0]), Math.floor(p.pos[1] + p.eye), Math.floor(p.pos[2]));
    this.entityLight = BlockLight.brightness(this.held.lightLevel); // kecerahan 0..1 di mata pemain; dibaca layer pemain
    if (p.pos[1] < W.minY) { this.held.lightLevel = 0; this.entityLight = 0; }
    this.heldOff.lightLevel = this.held.lightLevel; // di bawah dunia (void) tidak ada cahaya: entitas tampak hitam, seperti Java
    if (p.pos[1] < W.respawnY) ctx.death.kill("outOfWorld"); // melewati void = mati ("fell out of the world"), termasuk Spectator; kembali ke awal lewat Respawn
  }

  render(camera) {
    this.updateShadow(camera);
    this.terrain.render(camera);
    if (this.chestRender) this.chestRender.render(camera);
    if (this.doorRender) this.doorRender.render(camera);
    if (this.bedRender) this.bedRender.render(camera);
    if (this.modelRender) this.modelRender.render(camera);
    if (this.stairRender) this.stairRender.render(camera);
    const m = this.interaction.mining, pl = this.ctx.player;
    if (m.stage >= 0 && pl.survival && !pl.dead) this.crack.render(camera, m.x, m.y, m.z, m.stage, this.shapeRel(m.x, m.y, m.z));
    const fc = this.ctx.freecam, t = (fc && fc.driving()) || this.interaction.mobAim ? null : this.interaction.aim(); // arah terbaru (setelah kamera diputar frame ini); Free Cam bebas atau mob lebih dekat: tanpa sorotan blok
    if (t && !this.ctx.player.dead && !this.ctx.player.spectator) this.outline.render(camera, t.x, t.y, t.z, this.outlineShape(t.x, t.y, t.z));
    this.drops.cull();   // kerucut pandang sudah diperbarui terrain: item di luar layar dilewati (gambar + bayangan)
    this.renderShadows(camera);
    this.drops.render(camera);
    this.particles.render(camera);
  }

  // Kotak relatif sel untuk blok yang lebih kecil dari satu sel (chest, pintu), atau null untuk kubus penuh
  shapeRel(x, y, z) {
    const b = this.shapeTmp, id = this.grid.get(x, y, z);
    if (id === 0 || !this.partial(id, x, y, z, b)) return null;
    b[0] -= x; b[3] -= x; b[1] -= y; b[4] -= y; b[2] -= z; b[5] -= z;
    return b;
  }

  // Bentuk garis seleksi: bed memakai kasur + kaki, tangga lempeng + anak tangga (daftar kotak); lainnya satu kotak (atau null = sel penuh)
  outlineShape(x, y, z) {
    if (this.stairs && this.stairs.isStair[this.grid.get(x, y, z)] === 1) { const s = this.stairs.shapeRel(x, y, z); if (s) return s; }
    if (this.beds && this.beds.isBed[this.grid.get(x, y, z)] === 1) { const s = this.beds.shapeRel(x, y, z); if (s) return s; }
    return this.shapeRel(x, y, z);
  }

  // Shadow map matahari: hanya bila pack aktif memintanya dan pemain menyalakannya (Video Settings > Shaders packs...)
  updateShadow(camera) {
    const set = ShaderPack.getSettings(), t = this.ctx.time;
    if (!t || !ShaderPack.wants("shadow") || set.shadows === false) { this.res.shadow = null; return; }
    const sunY = Math.sin(t.sunElevation * Math.PI / 180);
    this.res.shadow = this.sunShadow.update(camera, t, { size: set.shadowRes || 1024, dist: set.shadowDist || 96 }, sunY);
  }

  // Bayangan bulat: item di tanah, dan pemain bila terlihat (bukan orang pertama, seperti Minecraft)
  renderShadows(camera) {
    if (!this.entityShadows) return;
    const sh = this.shadows, items = this.drops.items;
    sh.begin();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.vis && !it.fly && this.chunks.inDetail(Math.floor(it.x) >> 4, Math.floor(it.z) >> 4)) sh.add(it.x, this.drops.feetY(it), it.z, 0.15, 0.75);
    }
    const p = this.ctx.player;
    // Pemain: terlihat di kamera belakang dan depan (bukan orang pertama)
    if (this.mobs) this.mobs.shadows(sh);   // mob (ayam, ...): MobLayer mengisi this.mobs
    if (camera.mode !== PerspectiveMode.FIRST_PERSON && !p.spectator && !p.sleeping && !(p.dead && isRemoved(p.deathTime))) sh.add(p.pos[0], p.pos[1], p.pos[2], 0.5, 1);
    sh.flush(camera);
  }

  dispose() {
    this.ctx.world.setCollider(null);
    this.ctx.camera.setClip(null);
    this.ctx.chests = null;
    this.ctx.doors = null;
    this.ctx.models = null;
    this.ctx.beds = null;
    this.ctx.stairs = null;
    if (this.ctx.sleep) this.ctx.sleep.detach();
    if (this.stairRender) this.stairRender.dispose();
    if (this.stairs) this.stairs.dispose();
    if (this.bedRender) this.bedRender.dispose();
    if (this.beds) this.beds.dispose();
    if (this.modelRender) this.modelRender.dispose();
    if (this.models) this.models.dispose();
    if (this.doorRender) this.doorRender.dispose();
    if (this.doors) this.doors.dispose();
    if (this.chestRender) this.chestRender.dispose();
    if (this.chests) this.chests.dispose();
    this.interaction = null;
    this.held.dispose();
    this.heldOff.dispose();
    this.drops.dispose();
    this.shadows.dispose();
    this.outline.dispose();
    this.crack.dispose();
    this.foot.dispose();
    this.spread.dispose();
    this.particles.dispose();
    this.sunShadow.dispose();
    this.terrain.dispose();
    this.chunks.dispose();
    this.light.dispose();
    this.res.dispose();
    this.grid.dispose();
    this.ctx = null;
  }
}
