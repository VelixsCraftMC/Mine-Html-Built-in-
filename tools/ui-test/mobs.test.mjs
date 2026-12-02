// Tes mob (ayam): animasi kaki dan sayap, panik, pukulan + crit + cooldown, mati, selector @e, dan command kill/tp.
// Berjalan tanpa peramban: grid datar tiruan (lantai di y = 0) dan konteks game minimal.
import { install } from "./fake-dom.mjs";
import { readFileSync } from "node:fs";
install();
const P = new URL("../../src/", import.meta.url).pathname, A = new URL("../../assets/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

const { MobStore } = await import(P + "features/mobs/mob-store.js");
const { CHICKEN } = await import(P + "features/mobs/chicken/chicken-type.js");
const { buildGeoParts } = await import(P + "features/mobs/mob-model.js");
const { Mat4 } = await import(P + "core/math/mat4.js");
const { GameClock } = await import(P + "core/clock/game-clock.js");
const { CommandRegistry } = await import(P + "command/command-registry.js");
const { runCommand } = await import(P + "command/run-command.js");
const { CommandError, Reader } = await import(P + "command/syntax.js");
const { entitiesArg, resolveEntities } = await import(P + "command/arg-types.js");
const kill = (await import(P + "command/player/kill.js")).default;
const tp = (await import(P + "command/player/tp.js")).default;
const xp = (await import(P + "command/player/xp.js")).default;
CommandRegistry.registerAll([kill, tp, xp]);

// Lantai datar di y = 0 (blok padat di bawah y < 0). Cukup untuk jalan, jatuh, dan tabrakan lantai.
const grid = {
  chunkAt: () => ({}),
  isSolid: (x, y) => y < 0,
  overlapsBox(x0, y0, z0, x1, y1, z1, hit) {
    let any = false;
    for (let by = Math.floor(y0); by <= Math.floor(y1 - 1e-7); by++) if (by < 0) { any = true; break; }
    if (any && hit) { hit[0] = 0; hit[1] = 99; }
    return any;
  }
};

function world(setup = {}) {
  const player = Object.assign({ pos: [0, 0, 0], eye: 1.62, dead: false, spectator: false, onGround: true, flying: false,
    sprinting: false, vel: [0, 0, 0], attackAt: -1e9, aimEntity: false, survival: true }, setup.player || {});
  const death = { calls: 0, kill() { this.calls++; return true; } };
  const chat = { lines: [], system(t, c) { this.lines.push({ t, c }); }, add() {} };
  const ctx = { player, options: { playerName: "Steve" }, death, chat };
  const store = new MobStore(ctx, grid);
  const fx = { hits: [], poofs: [], hit(m, x, y, z, crit) { this.hits.push({ crit, x, y, z }); }, poof(x, y, z) { this.poofs.push([x, y, z]); } };
  store.fx = fx;
  ctx.mobs = store;
  return { ctx, player, store, fx, death, chat };
}

// Titik bidik di pusat mob dari mata pemain (sinar searah, tanpa kesalahan pandang)
function aimAt(store, m) {
  const tx = m.x, ty = m.y + m.height * 0.5, tz = m.z, dx = tx, dy = ty - 1.62, dz = tz;
  const l = Math.hypot(dx, dy, dz);
  return store.pick(0, 1.62, 0, [dx / l, dy / l, dz / l], 20);
}

// ---- 1. Animasi kaki: berjalan mengayun, berhenti kembali diam ----
{
  const w = world();
  const m = w.store.spawn("chicken", 0, 0, 10, { yaw: Math.PI });
  m.ai.move = "walk"; m.ai.tx = 0; m.ai.tz = -10; m.ai.timer = 0; m.ai.stuck = 0; m.ai.lx = m.x; m.ai.lz = m.z;
  let maxLeg = 0, minLeg = 0, speedSum = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    w.store.tick();
    const leg = CHICKEN.pose({ headYaw: 0, headPitch: 0, limbPos: m.limbPos, limbSpeed: m.limbSpeed, flap: 0, destPos: 0 }, {}).leg0[0];
    maxLeg = Math.max(maxLeg, leg); minLeg = Math.min(minLeg, leg);
    if (i >= 20) { speedSum += Math.hypot(m.x - m.px, m.z - m.pz); n++; }
  }
  ok(m.z < 10 - 1, "ayam berjalan menuju tujuan (bergerak sejauh > 1 blok)");
  ok(m.limbSpeed > 0.35, "kecepatan ayun kaki naik saat berjalan (limbSpeed " + m.limbSpeed.toFixed(3) + ")");
  ok(maxLeg > 1.2 && minLeg < -1.2, "kaki berayun maju dan mundur (~80 derajat, " + maxLeg.toFixed(2) + " / " + minLeg.toFixed(2) + " rad)");
  ok(near(speedSum / n, 0.1, 0.005), "kecepatan jalan 0,1 blok/tick (" + (speedSum / n).toFixed(4) + ")");
  m.ai.move = "stay"; m.ai.timer = 9999; m.vx = m.vz = 0;
  for (let i = 0; i < 60; i++) w.store.tick();
  ok(m.limbSpeed < 0.01, "berdiri diam: ayun kaki mereda (" + m.limbSpeed.toFixed(4) + ")");
  const pose = CHICKEN.pose({ headYaw: 0, headPitch: 0, limbPos: m.limbPos, limbSpeed: m.limbSpeed, flap: 0, destPos: 0 }, {});
  ok(Math.abs(pose.leg0[0]) < 0.02, "berdiri diam: kaki kembali lurus");
}

// ---- 2. Sayap: terangkat keluar dan ke atas (bukan masuk badan) ----
{
  const geo = JSON.parse(readFileSync(A + "models/entity/chicken/chicken.geo.json", "utf8"));
  const parts = buildGeoParts(geo, CHICKEN.model.groups);
  const tips = (k, rz) => {
    const p = parts[k], pos = p.mesh.positions, M = Mat4.create();
    Mat4.translate(M, M, p.pivot);
    if (rz) Mat4.rotateZ(M, M, rz);
    const xs = [], ys = [];
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      xs.push(M[0] * x + M[4] * y + M[8] * z + M[12]); ys.push(M[1] * x + M[5] * y + M[9] * z + M[13]);
    }
    return { xmin: Math.min(...xs), xmax: Math.max(...xs), ymax: Math.max(...ys) };
  };
  const full = CHICKEN.pose({ headYaw: 0, headPitch: 0, limbPos: 0, limbSpeed: 0, flap: Math.PI / 2, destPos: 1 }, {});
  const rest0 = tips("wing0", 0), up0 = tips("wing0", full.wing0[2]);
  const rest1 = tips("wing1", 0), up1 = tips("wing1", full.wing1[2]);
  ok(up0.xmax > rest0.xmax + 0.1, "sayap kanan (wing0) bergerak keluar dari badan");
  ok(up0.ymax > rest0.ymax + 0.1, "sayap kanan (wing0) terangkat ke atas");
  ok(up1.xmin < rest1.xmin - 0.1, "sayap kiri (wing1) bergerak keluar dari badan");
  ok(up1.ymax > rest1.ymax + 0.1, "sayap kiri (wing1) terangkat ke atas");
  ok(up0.xmin > 0.1, "sayap kanan tidak menembus pusat badan (x min " + up0.xmin.toFixed(3) + ")");
  const still = CHICKEN.pose({ headYaw: 0, headPitch: 0, limbPos: 0, limbSpeed: 0, flap: 1, destPos: 0 }, {});
  ok(still.wing0[2] === 0 && still.wing1[2] === 0, "di tanah sayap tertutup (destPos 0)");
}

// ---- 3. Panik setelah terluka ----
{
  const w = world();
  const m = w.store.spawn("chicken", 3, 0, 3, {});
  w.store.hurt(m, 1, 0, 0);   // penyerang di (0, 0) = di belakang mob (arah menjauh = +x, +z)
  ok(m.health === 3 && m.hurtTime === 10 && m.panicLeft === 100, "terluka: darah 3, kedip 10 tick, panik 100 tick");
  ok(m.kbx > 0 && m.kbz > 0, "terluka: didorong menjauhi penyerang");
  for (let i = 0; i < 20; i++) w.store.tick();
  ok(m.ai.move === "panic", "selama panik: gerak = panic");
  let sum = 0;
  for (let i = 0; i < 5; i++) { w.store.tick(); sum += Math.hypot(m.x - m.px, m.z - m.pz); }
  ok(near(sum / 5, 0.14, 0.01), "kecepatan panik 1,4 x jalan (" + (sum / 5).toFixed(3) + " blok/tick)");
  ok(Math.hypot(m.x - 3, m.z - 3) > 0.5 && Math.hypot(m.x - 3, m.z - 3) < 5 * 4, "lari menyebar tetapi tetap dekat");
  for (let i = 0; i < 90; i++) w.store.tick();
  ok(m.panicLeft === 0 && m.ai.move !== "panic", "panik berhenti setelah 100 tick tanpa terluka lagi");
  ok(m.hurtTime === 0, "kedip merah habis");
}

// ---- 4. Pukulan, cooldown, dan crit ----
{
  const w = world();
  const m = w.store.spawn("chicken", 0, 0, 5, { yaw: Math.PI });
  m.ai.move = "stay"; m.ai.timer = 9999;
  GameClock.advance(1000);
  let p = aimAt(w.store, m);
  ok(p && p.mob === m, "sinar dari pemain mengenai ayam di depan");
  ok(w.store.attack(p) === true, "pukulan tangan kosong kena");
  ok(m.health === 3 && w.fx.hits.at(-1).crit === false, "pukulan biasa: 1 kerusakan, tanpa crit");
  ok(w.player.aimEntity === true, "sasaran mob: ikon pedang di crosshair");
  ok(w.store.attack(aimAt(w.store, m)) === false, "cooldown 250 ms: pukulan kedua ditolak");
  GameClock.advance(260);
  w.player.onGround = false; w.player.vel[1] = -3;
  ok(w.store.attack(aimAt(w.store, m)) === true && near(m.health, 1.5) && w.fx.hits.at(-1).crit === true, "jatuh (lompat lalu serang): critical, 1,5 kerusakan");
  GameClock.advance(260); w.player.sprinting = true;
  w.store.attack(aimAt(w.store, m));
  ok(w.fx.hits.at(-1).crit === false, "lari sambil jatuh: bukan critical");
  w.player.sprinting = false; GameClock.advance(260); w.player.vel[1] = 2;
  ok(w.store.attack(aimAt(w.store, m)) && w.fx.hits.at(-1).crit === false, "naik (belum jatuh): bukan critical");
  w.player.vel[1] = -2; w.player.onGround = true;
  ok(w.fx.hits.length === 4, "setiap pukulan yang kena memicu efek");
  // pukulan tepat dari depan (pemain di (0,0,0), ayam di (0,0,5)): dorongan harus ke +z, menjauh
  const w2 = world(), f = w2.store.spawn("chicken", 0, 0, 5, {});
  f.ai.move = "stay"; f.ai.timer = 9999; GameClock.advance(1000);
  w2.store.attack(aimAt(w2.store, f));
  ok(near(f.kbx, 0, 1e-6) && f.kbz > 0.39, "pukulan dari depan: dorongan tepat menjauh (+z, 0,4 blok/tick)");
}

// ---- 5. Mati: roboh 20 tick, lalu asap dan hilang ----
{
  const w = world();
  const m = w.store.spawn("chicken", 0, 0, 5, {});
  m.ai.move = "stay"; m.ai.timer = 9999;
  w.store.hurt(m, 99, 0, 0);
  ok(m.dying && m.health === 0, "darah habis: roboh (dying)");
  ok(aimAt(w.store, m) === null, "mob yang roboh tidak bisa dipukul");
  for (let i = 0; i < 19; i++) w.store.tick();
  ok(w.store.mobs.includes(m) && w.fx.poofs.length === 0, "selama 19 tick masih ada, belum asap");
  w.store.tick();
  ok(!w.store.mobs.includes(m) && w.fx.poofs.length === 1, "tick ke-20: asap sekali lalu hilang");
  const k = w.store.spawn("chicken", 1, 0, 5, {});
  w.store.kill(k);
  for (let i = 0; i < 20; i++) w.store.tick();
  ok(!w.store.mobs.includes(k) && w.fx.poofs.length === 2, "kill(): roboh lalu asap dan hilang (seperti /kill)");
}

// ---- 6. Parser selector @e ----
{
  const parse = text => entitiesArg().parse(new Reader(text, 0));
  ok(parse("@e").selector === "e" && parse("@e").type === null, "parse @e");
  ok(parse("@e[type=chicken]").type === "chicken", "parse @e[type=chicken]");
  ok(parse("@e[type=minecraft:chicken]").type === "chicken", "parse id dengan namespace minecraft:");
  ok(parse("@e[type=player]").type === "player", "parse @e[type=player]");
  ok(parse("@a").selector === "a" && parse("Steve").name === "Steve", "parse @a dan nama pemain");
  const bad = t => { try { parse(t); return false; } catch (e) { return e instanceof CommandError; } };
  ok(bad("@x"), "selector tak dikenal ditolak");
  ok(bad("@e[type=pig]"), "tipe mob tak dikenal ditolak");
  ok(bad("@e[name=Bob]"), "opsi selain type ditolak");
  ok(bad("@e[type=chicken"), "kurung opsi tidak ditutup ditolak");
}

// ---- 7. Resolusi target ----
{
  const w = world();
  const a = w.store.spawn("chicken", 0, 0, 5, {});
  const b = w.store.spawn("chicken", 1, 0, 5, {});
  const dead = w.store.spawn("chicken", 2, 0, 5, {}); w.store.hurt(dead, 99);
  const r = t => resolveEntities(w.ctx, entitiesArg().parse(new Reader(t, 0)));
  const all = r("@e");
  ok(all.filter(x => x.kind === "player").length === 1 && all.filter(x => x.kind === "mob").length === 2, "@e = pemain + mob hidup (yang roboh tidak ikut)");
  ok(r("@e[type=chicken]").every(x => x.kind === "mob") && r("@e[type=chicken]").length === 2, "@e[type=chicken] = hanya ayam");
  ok(r("@e[type=player]").length === 1 && r("@e[type=player]")[0].kind === "player", "@e[type=player] = hanya pemain");
  ok(r("@a").length === 1 && r("@a")[0].kind === "player", "@a = pemain saja");
  ok(r("Steve")[0].kind === "player", "nama pemain cocok");
  let err = null; try { r("Alex"); } catch (e) { err = e; }
  ok(err && err.raw && err.raw.includes("No entity"), "nama lain: 'No entity was found'");
  err = null; try { r("@s[type=chicken]"); } catch (e) { err = e; }
  ok(err !== null, "@s[type=chicken] tidak cocok dengan pemain: error");
}

// ---- 8. Command lewat runCommand (jalur /kill dan /tp yang sebenarnya) ----
{
  const w = world();
  const a = w.store.spawn("chicken", 0, 0, 5, {});
  const b = w.store.spawn("chicken", 1, 0, 5, {});
  runCommand(w.ctx, "/kill @e[type=chicken]");
  ok(a.dying && b.dying, "/kill @e[type=chicken] membuat semua ayam roboh");
  ok(w.death.calls === 0, "/kill @e[type=chicken] tidak membunuh pemain");
  for (let i = 0; i < 21; i++) w.store.tick();
  ok(w.store.mobs.length === 0 && w.fx.poofs.length === 2, "ayam hilang dengan asap setelah /kill");
  const c = w.store.spawn("chicken", 4, 0, 4, {});
  runCommand(w.ctx, "/tp @e[type=chicken] 9 0 -3");
  ok(near(c.x, 9.5) && near(c.z, -2.5), "/tp @e[type=chicken] 9 0 -3 memindahkan ayam ke (9.5, -2.5)");
  ok(w.chat.lines.at(-1).t.startsWith("Teleported 1 entity"), "pesan /tp untuk mob");
  runCommand(w.ctx, "/kill @s");
  ok(w.death.calls === 1, "/kill @s membunuh pemain");
  const e = w.store.spawn("chicken", 0, 0, 2, {});
  runCommand(w.ctx, "/kill @e");
  ok(e.dying && w.death.calls === 2, "/kill @e membunuh pemain dan mob");
  runCommand(w.ctx, "/kill @e[type=pig]");
  ok(w.chat.lines.at(-1).c === "red" && w.chat.lines.at(-1).t.includes("Unknown entity type 'pig'"), "tipe tak dikenal: pesan merah");
  runCommand(w.ctx, "/xp add @e 5");
  ok(w.chat.lines.at(-1).c === "red" && w.chat.lines.at(-1).t.includes("Only players"), "/xp tidak menerima @e (hanya pemain)");
  runCommand(w.ctx, "/kill Alex");
  ok(w.chat.lines.at(-1).t.includes("No entity"), "/kill nama lain: 'No entity was found'");
}

// ---- 9. Integrasi BlockInteraction: tap/tahan pada mob, spawn egg, dan blok di depan mob ----
{
  const { BlockInteraction } = await import(P + "features/blocks/block-interaction.js");
  const { BlockTypes } = await import(P + "features/blocks/block-types.js");
  const air = { get: () => 0, isSolid: () => false, inRange: () => true, set: () => false, overlapsBox: () => false, shape: null };
  const eggNum = (() => {
    BlockTypes.add({ id: "spawn_egg_chicken", name: "Chicken Spawn Egg", properties: { item_only: true, spawn_egg: "chicken" },
      render: { opaque: false, cull_same: false, ao: false, keep_lod: false }, tex: {}, tint: {}, itemTint: null, rotations: [0], faces: {}, itemFaces: {}, particle: null });
    return BlockTypes.idOf("spawn_egg_chicken");
  })();
  const make = (w, { tap = false, hold = false, held = 0, grid = air } = {}) => {
    const inv = { selected: 0, selectedBlock: () => held, offhandBlock: () => 0, take() {} };
    const ctx = Object.assign({}, w.ctx, { action: { peekAttack: () => tap, isMining: () => hold, consumeAttack() {} }, inventory: inv, screens: null, move: { sneak: false }, vitals: null, camera: { yaw: Math.PI, pitch: 0.35 } });   // menghadap +z, menunduk ke pusat ayam (y 0,35 dari mata 1,62 pada jarak 3,5; jangkauan Survival 4,5)
    w.ctx.action = ctx.action; w.ctx.inventory = inv; w.ctx.move = ctx.move;
    w.ctx.camera = ctx.camera; w.ctx.screens = null; w.ctx.vitals = null;
    return new BlockInteraction(w.ctx, grid, { burst() {} }, { spawn() {} }, null, null, null, null);
  };
  // a. tap dengan tangan kosong pada ayam di depan: kena, tanpa memasang blok
  {
    const w = world(), m = w.store.spawn("chicken", 0, 0, 3.5, {}); m.ai.move = "stay"; m.ai.timer = 9999;
    GameClock.advance(1000);
    const bi = make(w, { tap: true });
    bi.update(16);
    ok(m.health === 3 && w.player.aimEntity === true && w.player.aimBlock === true, "tap pada ayam: pukulan kena dan ikon pedang aktif");
  }
  // b. tahan: pukulan berulang setiap 250 ms (cooldown), bukan menghancurkan blok
  {
    const w = world(), m = w.store.spawn("chicken", 0, 0, 3.5, {}); m.ai.move = "stay"; m.ai.timer = 9999;
    GameClock.advance(1000);
    const bi = make(w, { hold: true });
    for (let t = 0; t < 600; t += 50) { GameClock.advance(50); bi.update(50); }
    ok(near(m.health, 1), "tahan 600 ms pada ayam: 3 pukulan (t=0, 250, 500 ms), darah tersisa 1 (" + m.health.toFixed(2) + ")");
    ok(bi.mining.stage === undefined || bi.mining.stage < 0, "tahan pada ayam: tidak memulai menghancurkan blok");
  }
  // c. spawn egg di tangan pada ayam dewasa: anak ayam muncul, induk tidak terpukul
  {
    const w = world(), m = w.store.spawn("chicken", 0, 0, 3.5, {}); m.ai.move = "stay"; m.ai.timer = 9999;
    GameClock.advance(1000);
    const bi = make(w, { tap: true, held: eggNum });
    const before = w.store.mobs.length;
    bi.update(16);
    ok(w.store.mobs.length === before + 1 && m.health === 4, "spawn egg pada ayam dewasa: anak muncul, tidak ada pukulan");
    ok(w.store.mobs.some(x => x.baby), "anak ayam (bayi) yang muncul");
  }
  // d. blok lebih dekat dari ayam: tap memasang/menghancurkan blok, bukan memukul ayam di baliknya
  {
    const blocked = Object.assign({}, air, { get: (x, y, z) => (x === 0 && y === 0 && z === 2 ? 7 : 0), isSolid: (x, y, z) => (x === 0 && y === 0 && z === 2) });
    const w = world(), m = w.store.spawn("chicken", 0, 0, 3.5, {}); m.ai.move = "stay"; m.ai.timer = 9999;
    GameClock.advance(1000);
    const bi = make(w, { tap: true, grid: blocked });
    bi.update(16);
    ok(bi.target !== null && bi.target.z === 2, "sinar mengenai blok di depan ayam (z = 2)");
    ok(m.health === 4 && w.player.aimEntity === false && bi.mobAim === null, "blok lebih dekat dari ayam: ayam tidak dipukul");
  }
}

// ---- 10. Tipe ayam: data pokok ----
ok(CHICKEN.health === 4 && CHICKEN.panicSpeed === 1.4, "ayam: darah 4 dan kecepatan panik 1,4");

console.log(fails ? `${fails} GAGAL` : "semua lulus");
process.exit(fails ? 1 : 0);
