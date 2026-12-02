// Tes logika murni: Tab + 1 spasi, migrasi Attack Indicator, aksi F3 di keybinds, hotbar mode indikator + offhand mati, F1 sembunyikan HUD + F2 screenshot
import { install } from "./fake-dom.mjs";
install();
globalThis.localStorage = { getItem: () => null, setItem() {} };
const P = new URL("../../src/", import.meta.url).pathname;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL:", m); } else console.log("ok:", m); };

// --- Tab / ketuk saran: tepat satu spasi ---
const { applyCompletion } = await import(P + "command/suggest.js");
let r = applyCompletion("/gam", 4, 1, "gamemode");
ok(r.value === "/gamemode " && r.pos === 10, "command terpilih -> '/gamemode ' (satu spasi)");
r = applyCompletion("/gamemode cr", 12, 10, "creative");
ok(r.value === "/gamemode creative " && r.pos === 19, "enum terpilih -> satu spasi di belakang");
r = applyCompletion("/gam x", 4, 1, "gamemode");
ok(r.value === "/gamemode x" && r.pos === 10, "sudah ada spasi di kanan kursor: tidak jadi dua spasi");

// --- skema: boolean lama dimigrasi ---
const { OptionSchema } = await import(P + "core/options/option-schema.js");
const a = OptionSchema.controls.attackIndicator;
ok(a.check(true) === "crosshair" && a.check(false) === "off" && a.check("hotbar") === "hotbar" && a.check("x") === undefined, "attackIndicator: true/false lama + 3 mode, nilai aneh ditolak");
ok(OptionSchema.controls.offhandSlot.def === true, "offhandSlot default ON");

// --- keybinds: F3 + Debug Options bisa diatur ---
const { KeyBinds } = await import(P + "features/keybinds/keybinds.js");
const { ACTIONS } = await import(P + "features/keybinds/key-actions.js");
const kb = new KeyBinds(ACTIONS);
ok(kb.find("F3", []) && kb.find("F3", []).id === "debug" && kb.find("F6", []).id === "debugOptions", "F3 dan F6 terdaftar sebagai aksi");
ok(kb.text("debug") === "F3" && kb.text("debugOptions") === "F6", "teks tombol F3 / F6");
kb.set("debug", ["KeyJ"]);
ok(kb.find("KeyJ", []).id === "debug" && !kb.find("F3", []), "F3 bisa diganti ke J");

// --- BindDispatch: aksi typing jalan saat mengetik, aksi lain tidak ---
const { BindDispatch } = await import(P + "core/input/bind-dispatch.js");
let pressed = 0, released = 0;
const kb2 = new KeyBinds(ACTIONS);
const ctx = { debug: { pressF3() { pressed++; }, releaseF3() { released++; }, held: false, openOptions() {} } };
const inp = { typing: () => true, playing: false, held: new Set(), ctx };
const bd = new BindDispatch(inp, kb2), ev = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, preventDefault() {}, repeat: false };
ok(bd.down("F3", ev) === true && pressed === 1, "F3 jalan walau kolom chat fokus");
bd.up("F3");
ok(released === 1, "lepas F3 memanggil releaseF3");
ok(bd.down("KeyW", ev) === false, "W tidak jalan saat mengetik");

// --- Hotbar: indikator di samping + offhand mati ---
const { Inventory, OFFHAND } = await import(P + "features/inventory/inventory.js");
const { Hotbar } = await import(P + "screens/hud/widgets/hotbar.js");
const { GameClock } = await import(P + "core/clock/game-clock.js");
const { MoveConfig } = await import(P + "features/movement/config.js");
const inv = new Inventory();
inv.set(0, 1, 5); inv.set(OFFHAND, 1, 3);
const player = { spectator: false, dead: false, attackAt: -1e9 };
const hctx = { inventory: inv, player, options: { hotbarScale: 1, guiScale: 0, controls: { attackIndicator: "hotbar", offhandSlot: true } }, profile: { mainLeft: false } };
const hb = new Hotbar(document.createElement("div"), hctx);
hb.layout({ x: 0, y: 0, w: 400, h: 100 });
{ const top0 = hb.topCss; hctx.cinematic = { k: 1, hotbarOff: () => false, inset: () => 80 };   // black bar penuh: hotbar TIDAK boleh bergeser
  hb.layout({ x: 0, y: 0, w: 400, h: 100 }); ok(hb.topCss === top0, "hotbar tidak bergeser saat black bar cinematic penuh (top " + top0 + ")"); delete hctx.cinematic; }
const base = hb.rightEdge();
hb.sync();
ok(hb.atk.bg.style.display !== "block", "cooldown pulih: indikator tersembunyi");
player.attackAt = GameClock.now - MoveConfig.attackCooldownMs / 2;
hb.sync();
ok(hb.atk.bg.style.display === "block" && hb.atk.step > 0 && hb.atk.step < 18, "cooldown jalan: indikator tampil terisi sebagian (" + hb.atk.step + ")");
ok(hb.atk.side === "right", "Main Hand kanan: indikator di kanan hotbar");
hctx.options.controls.attackIndicator = "crosshair"; const noInd = hb.rightEdge();
ok(base > noInd, "mode Hotbar menambah ruang di kanan (tombol HUD bergeser)");
hb.sync();
ok(hb.atk.bg.style.display === "none", "mode bukan Hotbar: indikator hotbar mati");
ok(hb.off.slot.style.display === "block", "offhand ON + terisi: kotak tampil");
hctx.options.controls.offhandSlot = false; inv.offhandEnabled = false; inv.version++;
hb.sync();
ok(hb.off.slot.style.display === "none", "offhand OFF: kotak disembunyikan");
ok(inv.swapOffhand(0) === false && inv.offhandBlock() === 0, "offhand OFF: tukar tangan dan blok offhand tidak bekerja");
inv.unequipOffhand();
ok(inv.counts[OFFHAND] === 0, "unequipOffhand mengembalikan isi ke inventory");

// --- F1 sembunyikan HUD + F2 screenshot: aksi keybinds, tombol atas, status, HudScreen, Screenshot ---
const kb3 = new KeyBinds(ACTIONS);
ok(kb3.find("F1", []).id === "hideHud" && kb3.find("F2", []).id === "screenshot", "F1 dan F2 terdaftar sebagai aksi");
ok(kb3.text("hideHud") === "F1" && kb3.text("screenshot") === "F2", "teks tombol F1 / F2");
let hudCalls = 0, shotCalls = 0;
const ctx3 = { hudVis: { toggle() { hudCalls++; } }, shot: { request() { shotCalls++; } } };
const bd3 = new BindDispatch({ typing: () => true, playing: false, held: new Set(), ctx: ctx3 }, kb3);
ok(bd3.down("F1", ev) === true && hudCalls === 1 && bd3.down("F2", ev) === true && shotCalls === 1, "F1/F2 jalan walau chat fokus atau menu terbuka");

const { HudVisibility } = await import(P + "features/capture/hud-visibility.js");
const hv = new HudVisibility();
ok(hv.hidden === false && hv.toggle() === true && hv.hidden && hv.toggle() === false, "HudVisibility: toggle bolak-balik");

const topBar = (await import(P + "screens/hud/controls/top-bar.js")).default;
ok(topBar.map(d => d.id).join() === "pause,freecam,cinematic,f1,f2,f3,chat,perspective", "tombol atas: Cam di samping pause, lalu cinematic, F1 dan F2 di samping kiri F3");
const xs = topBar.map(d => d.offsetPx[0]);
ok(xs.every((x, i) => i === 0 || x - xs[i - 1] === 34) && xs[0] + xs[7] === 0, "tombol atas rapat (34 px) dan simetris di tengah (" + xs.join(",") + ")");
let t1 = 0, t2 = 0;
topBar.find(d => d.id === "f1").onDown({ hudVis: { toggle() { t1++; } } });
topBar.find(d => d.id === "f2").onDown({ shot: { request() { t2++; } } });
ok(t1 === 1 && t2 === 1, "tombol F1 menyembunyikan HUD, tombol F2 meminta screenshot");
ok(topBar.filter(d => d.stay).map(d => d.id).join() === "f1,f2", "hanya F1 dan F2 yang tetap tampil saat HUD disembunyikan");

const { HudScreen } = await import(P + "screens/hud/hud-screen.js");
const hs = Object.create(HudScreen.prototype);
const mkEl = () => ({ style: { visibility: "" } });
const fades = [];
hs.root = mkEl(); hs.hid = true;
hs.items = [{ def: { id: "f1", stay: true }, control: { el: mkEl(), fade: v => fades.push(v) } }, { def: { id: "hotbar" }, control: { el: mkEl(), fade: v => fades.push("salah") } }];
hs.applyHidden();
ok(fades.length === 1 && fades[0] === true, "HUD tersembunyi: tombol stay (F1/F2) masuk mode transparan, kontrol lain tidak disentuh");
ok(hs.root.style.visibility === "hidden" && hs.items[0].control.el.style.visibility === "visible" && hs.items[1].control.el.style.visibility === "", "HUD tersembunyi: root hidden, tombol stay tetap visible");
hs.hid = false; hs.applyHidden();
ok(fades.length === 2 && fades[1] === false, "HUD ditampilkan lagi: tombol F1/F2 kembali tidak transparan");
ok(hs.root.style.visibility === "" && hs.items[0].control.el.style.visibility === "", "HUD ditampilkan lagi: visibility dibersihkan");

const { shotName, shotDims, Screenshot } = await import(P + "features/capture/screenshot.js");
ok(/^\d{4}-\d\d-\d\d_\d\d\.\d\d\.\d\d\.png$/.test(shotName(new Date(2026, 10, 30, 5, 2, 9))) && shotName(new Date(2026, 10, 30, 5, 2, 9)) === "2026-11-30_05.02.09.png", "nama berkas ala Minecraft");
let d = shotDims(852, 393, 720);
ok(d.h === 720 && d.w === Math.round(720 * 852 / 393), "ukuran landscape: tinggi = 720, lebar mengikuti rasio layar");
d = shotDims(393, 852, 480);
ok(d.w === 480 && d.h === Math.round(480 * 852 / 393), "ukuran portrait: sisi terpendek = 480");
ok(shotDims(800, 400, 1080).h === 1080 && shotDims(800, 400, 360).h === 360 && shotDims(800, 400, 999).h === 720, "360 / 1080 dikenali, ukuran aneh = 720");

// --- Cinematic Camera: penghalus kamera + black bar film ---
const { CinematicCamera, barHeight, hotbarOff: hotbarOffFn } = await import(P + "features/cinematic/cinematic-camera.js");
const smooths = [], ccx = { options: { cameraSmoothing: 1, controls: { cinematicKey: true, cinematicSpeed: 1 } }, camera: { setSmoothing: v => smooths.push(v) } };
const cin = new CinematicCamera(ccx);
ok(cin.active === false && cin.root.style.display === "none", "cinematic: awal mati, bar tersembunyi");
cin.update(16); ok(cin.k === 0 && cin.top.style.height === "0px" && cin.root.style.display === "none", "cinematic: mati = bar setinggi 0 dan tersembunyi");
ok(cin.toggle() === true && smooths.at(-1) === 6, "cinematic: nyala memasang penghalus lambat (6 pada kecepatan 1,0)");
for (let i = 0; i < 120; i++) cin.update(16);
const bh = barHeight(852, 393);
ok(cin.k === 1 && cin.top.style.height === bh + "px" && cin.bottom.style.height === bh + "px" && cin.root.style.display === "", "cinematic: bar atas dan bawah meluncur penuh (" + bh + "px)");
ok(bh >= Math.round(393 * 0.08) && bh <= Math.round(393 * 0.2) && barHeight(393, 852) === Math.round(852 * 0.2), "cinematic: tinggi bar dibatasi 8%..20% layar");
ccx.options.controls.cinematicSpeed = 2; cin.refresh(); ok(smooths.at(-1) === 3, "cinematic: kecepatan 2x = penghalus 3 (lebih cepat menyusul)");
ccx.options.controls.cinematicSpeed = 0.5; cin.refresh(); ok(smooths.at(-1) === 12, "cinematic: kecepatan 0,5x = penghalus 12 (lebih lambat)");
cin.toggle(); ok(cin.active === false && smooths.at(-1) === 1, "cinematic: dimatikan mengembalikan penghalus Options");
for (let i = 0; i < 120; i++) cin.update(16);
ok(cin.k === 0 && cin.root.style.display === "none", "cinematic: bar meluncur keluar lalu disembunyikan");
ok(cin.hotbarOff() === false, "cinematic: mati = hotbar tidak disembunyikan");
ccx.options.controls.cinematicStyle = "vanilla"; ccx.options.controls.cinematicHotbar = false; cin.toggle();
for (let i = 0; i < 120; i++) cin.update(16);
ok(cin.active && cin.style() === "vanilla" && cin.k === 0 && cin.hotbarOff() === false && smooths.at(-1) === 12, "cinematic vanilla: hanya penghalus kamera; tanpa bar, hotbar tetap tampil");
ccx.options.controls.cinematicStyle = "film";
for (let i = 0; i < 120; i++) cin.update(16);
ok(cin.k === 1 && cin.hotbarOff() === true && hotbarOffFn(ccx) === false, "cinematic film: bar penuh, Cinematic Hotbar OFF menyembunyikan hotbar");
ccx.cinematic = cin; ok(hotbarOffFn(ccx) === true && hotbarOffFn({}) === false && hotbarOffFn(null) === false, "hotbarOff(ctx): aman untuk ctx tanpa cinematic");
ccx.options.controls.cinematicHotbar = true; ok(cin.hotbarOff() === false, "cinematic film: Cinematic Hotbar ON = hotbar tampil");
ccx.options.controls.cinematicStyle = "film"; cin.toggle();
for (let i = 0; i < 120; i++) cin.update(16);
ccx.options.controls.cinematicKey = false; ok(cin.toggle() === false && cin.active === false, "cinematic: dinonaktifkan di Controls = tidak bisa dinyalakan");
ccx.options.controls.cinematicKey = true; cin.toggle(); ccx.options.controls.cinematicKey = false; cin.update(16);
ok(cin.active === false, "cinematic: dinonaktifkan saat aktif = otomatis mati");
const cbtn = topBar.find(d => d.id === "cinematic"); let ct = 0;
cbtn.onDown({ cinematic: { toggle() { ct++; } } });
ok(ct === 1 && cbtn.isPressed({ cinematic: { active: true } }) === true && cbtn.isVisible({ options: { controls: { cinematicKey: false } } }) === false && cbtn.isVisible({ options: { controls: {} } }) === true, "tombol cinematic: ketuk = toggle, tampil ditekan saat aktif, hilang bila dinonaktifkan");
{ const ka = ACTIONS.find(a => a.id === "cinematic"); let n = 0; ka.down({ cinematic: { toggle() { n++; } } });
  ok(ka.def.join() === "F8" && n === 1 && ka.off({ options: { controls: { cinematicKey: false } } }) === true && ka.off({ options: { controls: {} } }) === false, "keyboard: F8 = cinematic, ditelan bila dinonaktifkan"); }
cin.dispose();

// --- skema + Controls: F1/F2/F3/F5 bisa dinonaktifkan, Screenshot HUD / Size ---
const C = OptionSchema.controls;
ok(["f1Key", "f2Key", "f3Key", "f5Key"].every(k => C[k].def === true && C[k].check(false) === false && C[k].check("x") === undefined), "skema: F1/F2/F3/F5 default ON, boolean");
ok(C.shotHud.def === "show" && C.shotHud.check("hide") === "hide" && C.shotHud.check("x") === undefined, "skema: shotHud show/hide");
ok(C.shotSize.def === 720 && [360, 480, 720, 1080].every(v => C.shotSize.check(v) === v) && C.shotSize.check(500) === undefined, "skema: shotSize 360/480/720/1080");
const { ENTRIES, cycleNext, cycleLabel, stateLabel } = await import(P + "screens/controls/controls-entries.js");
const E = id => ENTRIES.find(e => e.id === id);
ok(["f1", "f2", "f3", "f5", "shotHud", "shotSize"].every(id => E(id)), "Controls memuat F1, F2, F3, F5, Screenshot HUD, Screenshot Size");
{ const o = { controls: { cinematicKey: true, cinematicSpeed: 1, cinematicStyle: "film", cinematicHotbar: true } }, ES = E("cinematicStyle"), EH = E("cinematicHotbar");
  ok(ES && EH && C.cinematicStyle.def === "film" && C.cinematicStyle.check("vanilla") === "vanilla" && C.cinematicStyle.check("x") === undefined && C.cinematicHotbar.def === true, "Controls + skema: Cinematic Style (vanilla/film) dan Cinematic Hotbar");
  ok(cycleLabel(ES, o) === "Cinematic Style: Film" && (cycleNext(ES, o), cycleLabel(ES, o) === "Cinematic Style: Vanilla"), "ketuk Cinematic Style: Film -> Vanilla");
  ok(EH.locked(o) === true && (o.controls.cinematicStyle = "film", EH.locked(o) === false), "Cinematic Hotbar terkunci di Vanilla, aktif di Film"); }
const opt = { controls: { f1Key: true, f2Key: true, f3Key: true, f5Key: true, shotHud: "show", shotSize: 720 } };
cycleNext(E("shotSize"), opt); ok(opt.controls.shotSize === 1080 && cycleLabel(E("shotSize"), opt) === "Screenshot Size: 1080p HD", "ketuk Screenshot Size: 720p -> 1080p HD");
cycleNext(E("shotSize"), opt); cycleNext(E("shotSize"), opt); ok(opt.controls.shotSize === 480, "Size berputar 1080 -> 360 -> 480");
cycleNext(E("shotHud"), opt); ok(opt.controls.shotHud === "hide" && cycleLabel(E("shotHud"), opt) === "Screenshot HUD: Hide", "ketuk Screenshot HUD: Show -> Hide");
E("f5").set(opt, false); ok(stateLabel(E("f5"), opt) === "F5 Perspective: OFF", "F5 dimatikan: label OFF");
const calls = [];
const actx = { options: { controls: { f1Key: false, f3Key: false, f5Key: false } }, hudVis: { set: v => calls.push("hud" + v) }, debug: { cancelHold: () => calls.push("hold"), set: v => calls.push("dbg" + v) }, camera: { resetPerspective: () => calls.push("persp") } };
["f1", "f2", "f3", "f5"].forEach(id => { const e = E(id); if (e.apply) e.apply(actx); });
ok(calls.join() === "hudfalse,hold,dbgfalse,persp", "dimatikan: HUD tampil lagi, layar F3 mati, kamera kembali orang pertama");
actx.options.controls = { f1Key: true, f3Key: true, f5Key: true }; calls.length = 0;
["f1", "f3", "f5"].forEach(id => E(id).apply(actx));
ok(calls.length === 0, "dinyalakan lagi: tidak ada yang diubah");

// --- keyboard: aksi yang dinonaktifkan ditelan ---
let persp = 0;
const kbF = new KeyBinds(ACTIONS), pctx = { options: { controls: { f5Key: false } }, camera: { cyclePerspective() { persp++; } } };
const bdF = new BindDispatch({ typing: () => false, playing: true, held: new Set(), ctx: pctx }, kbF);
let prevented = 0;
const evF = { ...ev, preventDefault() { prevented++; } };
ok(bdF.down("F5", evF) === true && persp === 0 && prevented === 1, "F5 dinonaktifkan: ditelan (peramban tidak memuat ulang), perspektif tidak berubah");
pctx.options.controls.f5Key = true;
ok(bdF.down("F5", evF) === true && persp === 1, "F5 diaktifkan: perspektif berganti");
pctx.options = null;
ok(bdF.down("F5", evF) === true && persp === 2, "tanpa options: aksi tetap jalan (tidak error)");

// --- tombol sentuh atas ---
const vis = (id, key, on) => topBar.find(x => x.id === id).isVisible({ options: { controls: { [key]: on } } });
ok(vis("f1", "f1Key", false) === false && vis("f1", "f1Key", true) === true && vis("f2", "f2Key", false) === false && vis("f3", "f3Key", false) === false && vis("perspective", "f5Key", false) === false, "tombol sentuh F1/F2/F3/F5 hilang saat dinonaktifkan");
ok(!topBar.find(d => d.id === "f1").nocap && !topBar.find(d => d.id === "f2").nocap && !topBar.find(d => d.id === "pause").isVisible, "F1/F2 ikut tergambar di screenshot (tanpa nocap); tombol jeda selalu tampil");
const { ShotButton } = await import(P + "features/capture/shot-button.js");
const want = (top, f2 = true) => ShotButton.prototype.wanted.call(null, { screens: { top: top && { id: top } }, options: { controls: { f2Key: f2 } } });
ok(want("container") && want("inventory") && want("pause") && !want("hud") && !want("chat") && !want(null) && !want("container", false), "tombol F2 modal: tampil di container/inventory/menu, tidak di HUD/chat, hilang bila F2 OFF");

// --- DomPaint: fungsi murni ---
const { parseSize, parsePos, parseRepeat, tileStarts, DomPaint } = await import(P + "features/capture/dom-paint.js");
const box = { x: 0, y: 0, w: 100, h: 50 };
ok(parseSize("100% 100%", box, 8, 8).join() === "100,50" && parseSize("16px 16px", box, 8, 8).join() === "16,16" && parseSize("auto", box, 8, 4).join() === "8,4" && parseSize("32px auto", box, 8, 4).join() === "32,16", "background-size: persen, px, auto");
ok(parseSize("256px 256px", box, 8, 8, 0.5).join() === "128,128" && parsePos("0% -126px", box, 20, 10, 0.5).join() === "0,-63", "px ikut skala transformasi elemen (stage scale(1/dpr)); persen tidak");
ok(parsePos("0px -126px", box, 20, 10).join() === "0,-126" && parsePos("0% 100%", box, 20, 10).join() === "0,40" && parsePos("50% 50%", box, 20, 10).join() === "40,20", "background-position: px dan persen");
ok(parseRepeat("repeat no-repeat").join() === "true,false" && parseRepeat("repeat-x").join() === "true,false" && parseRepeat("no-repeat").join() === "false,false" && parseRepeat("repeat").join() === "true,true", "background-repeat");
ok(tileStarts(0, 16, true, 0, 40).join() === "0,16,32" && tileStarts(-5, 16, true, 0, 40).join() === "-5,11,27" && tileStarts(10, 16, false, 0, 40).join() === "10" && tileStarts(0, 0, true, 0, 40).length === 0, "tileStarts: ulang menutupi area, tanpa ulang = satu tile");

// --- DomPaint.collect: elemen palsu ---
const cs0 = { display: "block", opacity: "1", visibility: "visible", overflowX: "visible", overflowY: "visible", backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", imageRendering: "auto" };
const node = (cs, kids = [], extra = {}) => ({ tagName: extra.tag || "DIV", style: { zIndex: "" }, dataset: extra.dataset || {}, children: kids, offsetWidth: 100, width: extra.w || 0, height: extra.h || 0, _cs: { ...cs0, ...cs }, getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 50 }) });
globalThis.getComputedStyle = el => el._cs;
const dp = new DomPaint();
const cvEl = node({}, [], { tag: "CANVAS", w: 8, h: 8 });
const menu = node({ backgroundImage: "linear-gradient(rgba(16, 16, 16, 0.4), rgba(16, 16, 16, 0.48))" }, [
  node({ backgroundColor: "rgba(0, 0, 0, 0.5)" }), cvEl,
  node({ backgroundColor: "red" }, [], { dataset: { nocap: "1" } }), node({ backgroundColor: "red", display: "none" }),
  node({ backgroundColor: "red", opacity: "0" }), node({ backgroundColor: "blue", visibility: "hidden" }, [node({ backgroundColor: "green", visibility: "visible" })])
]);
const hud = node({ backgroundColor: "red" });
let ops = dp.collect([hud, menu]).map(o => o.t + (o.c ? ":" + o.c : ""));
ok(ops.join() === "fill:red,grad,fill:rgba(0, 0, 0, 0.5),cv,fill:green", "collect: gradien, warna, kanvas; nocap / display none / opacity 0 / visibility hidden dilewati (anak visible tetap)");
ops = dp.collect([hud, menu], hud).map(o => o.t);
ok(ops.join() === "grad,fill,cv,fill", "collect: root di skip (Hide HUD) dilewati seluruhnya");
const clipRoot = node({ overflowX: "hidden", overflowY: "hidden", backgroundColor: "red" }, [cvEl]);
ok(dp.collect([clipRoot]).map(o => o.t).join() === "clip,fill,cv,pop", "collect: overflow hidden = clip ... pop");
const bmNode = node({ backgroundColor: "white", mixBlendMode: "difference" });
ok(dp.collect([bmNode])[0].bm === "difference" && dp.collect([hud])[0].bm === "", "collect: mix-blend-mode (crosshair) terbawa; normal = kosong");
const scaled = node({ backgroundImage: 'url("http://x/b.png")', backgroundSize: "256px 256px", backgroundPosition: "0% 0%", backgroundRepeat: "no-repeat", backgroundOrigin: "padding-box", borderLeftWidth: "0px", borderRightWidth: "0px", borderTopWidth: "0px", borderBottomWidth: "0px" });
scaled.offsetWidth = 200;   // lebar layout 200, rect 100 -> skala efektif 0,5
ok(dp.collect([scaled])[0].s === 0.5, "collect: skala efektif = lebar rect / offsetWidth");
const imgEl = node({ backgroundImage: 'url("http://x/a.png")', backgroundSize: "100% 100%", backgroundPosition: "0% 0%", backgroundRepeat: "no-repeat", backgroundOrigin: "content-box", paddingLeft: "2px", paddingRight: "2px", paddingTop: "2px", paddingBottom: "2px", borderLeftWidth: "0px", borderRightWidth: "0px", borderTopWidth: "0px", borderBottomWidth: "0px", imageRendering: "pixelated" });
let started = [];
globalThis.Image = class { set src(v) { started.push(v); } };
const io = dp.collect([imgEl])[0];
ok(io.t === "img" && io.px && io.box.x === 12 && io.box.w === 96 && io.box.h === 46 && started[0] === "http://x/a.png", "collect: latar url() -> kotak content-box (padding 2px dipotong), gambar dimuat");
dp.collect([imgEl]); ok(started.length === 1, "gambar CSS dimuat sekali lalu dipakai ulang");

// --- Screenshot: alur request -> grab -> PNG ---
const realCreate = document.createElement, msgs = [], clicked = [];
let failBlob = false;
const g2 = { drawImage() {}, setTransform() {}, save() {}, restore() {}, imageSmoothingQuality: "", filter: "", globalCompositeOperation: "" };
globalThis.URL = { createObjectURL: () => "blob:x", revokeObjectURL() {} };
document.createElement = tag => tag === "a" ? { style: {}, click() { clicked.push(this.download); }, remove() {} }
  : { width: 0, height: 0, getContext: () => g2, toBlob(cb) { cb(failBlob ? null : {}); } };
document.body.appendChild = () => {};
const sctx = { options: { controls: { shotHud: "show", shotSize: 480 } }, glContext: { canvas: { width: 4, height: 3, style: { filter: "brightness(1.2)" } } }, screens: { stack: [], get: () => null, top: null }, chat: { system: (t, c) => msgs.push(t + "|" + c) } };
const sh = new Screenshot(sctx);
const settle = () => new Promise(r => setTimeout(r, 5));
sh.grab(); await settle();
ok(clicked.length === 0, "grab tanpa request tidak menyimpan apa pun");
sh.request(); sh.grab(); await settle();
ok(clicked.length === 1 && /^\d{4}-.*\.png$/.test(clicked[0]) && msgs[0].startsWith("Saved screenshot as "), "request + grab: PNG diunduh dan chat memberi tahu");
ok(sh.pending === false && sh.busy === false && sh.cv.width === 1, "request hanya berlaku satu kali; kanvas perantara dikecilkan");
ok(g2.filter === "none", "filter Brightness dipakai saat menyalin dunia lalu dilepas");
failBlob = true; sh.request(); sh.grab(); await settle();
ok(msgs[1] === "Couldn't save screenshot|red" && sh.busy === false, "toBlob gagal: pesan galat merah, siap lagi");
failBlob = false; sh.busy = true; sh.request();
ok(sh.pending === false, "request saat sibuk diabaikan");
document.createElement = realCreate;

// --- Black bar tidak menggeser HUD; Controls dipisah jadi halaman Cinematic Camera / Free Camera / Screenshot ---
{
  ok(typeof cin.inset === "undefined", "cinematic: tidak ada lagi inset(): bar bukan pengubah tata letak HUD");
  const { HudLayout } = await import(P + "screens/hud/hud-layout.js");
  const m = HudLayout.metrics(852, 393), def = { anchor: "bottom-center", offset: [0, -0.5] };
  const a = HudLayout.resolve(def, m, 852, 393);
  ok(a.y + a.h <= 393, "HUD ditata di layar penuh (tanpa bar)");
  const { PAGES, pageEntries } = await import(P + "screens/controls/controls-entries.js");
  const ids = list => list.map(e => e.id);
  ok(ids(pageEntries("cinematic")).join() === "cinematicSpeed,cinematic,cinematicStyle,cinematicHotbar", "halaman Cinematic Camera: " + ids(pageEntries("cinematic")).join());
  ok(ids(pageEntries("freecam")).join() === "freecamSpeed,freecam,freecamNoclip,freecamLock", "halaman Free Camera: " + ids(pageEntries("freecam")).join());
  ok(ids(pageEntries("zoom")).join() === "zoomMax,zoomSens,zoomPinch,zoomSensValue,zoomInAnim,zoomOutAnim", "halaman Zoom: " + ids(pageEntries("zoom")).join());
  ok(ids(pageEntries("screenshot")).join() === "f2,shotHud,shotSize", "halaman Screenshot: " + ids(pageEntries("screenshot")).join());
  const main = pageEntries(null), mid = ids(main);
  ok(["cinematic", "cinematicSpeed", "cinematicStyle", "cinematicHotbar", "freecam", "freecamSpeed", "freecamNoclip", "freecamLock", "f2", "shotHud", "shotSize", "zoomMax", "zoomSens", "zoomSensValue", "zoomPinch", "zoomInAnim", "zoomOutAnim"].every(id => !mid.includes(id)) && mid.includes("zoom"), "Controls utama tidak lagi memuat opsi kamera sinematik / free cam / screenshot");
  ok(Object.keys(PAGES).every(k => main.find(e => e.kind === "link" && e.screen === PAGES[k].screen && e.label === PAGES[k].title + "...")), "Controls utama punya link: Cinematic Camera..., Free Camera..., Screenshot...");
  ok(main.find(e => e.id === "keys") && main.find(e => e.id === "f1") && main.find(e => e.id === "f3") && main.find(e => e.id === "f5"), "Controls utama tetap memuat F1, F3, F5, Keyboard & Mouse");
  const all = ids(ENTRIES); ok(new Set(all).size === all.length, "id entri Controls unik");

  const { ControlsScreen } = await import(P + "screens/controls/controls-screen.js");
  const { ControlsPageScreen } = await import(P + "screens/controls/controls-page-screen.js");
  const mk = (cls, ...a) => { const tx = { options: { cameraSensitivity: 1, touchCircle: { enabled: true }, controls: { f1Key: true, f2Key: true, f3Key: true, f5Key: true, cinematicKey: true, cinematicSpeed: 1, cinematicStyle: "film", cinematicHotbar: true, freeCamKey: true, freeLockKey: true, freeLockDistance: 2, freeCamNoclip: true, freeCamSpeed: 1, freeCamLock: "follow", shotHud: "show", shotSize: 720, zoomMax: 16, zoomSens: "game", zoomSensValue: 0.5, zoomPinch: true, zoomInAnim: "smooth", zoomOutAnim: "smooth" } }, screens: { replaced: [], replace(id) { this.replaced.push(id); } } }; const sc = new cls(tx, ...a); return { sc, tx }; };
  const val = v => typeof v === "function" ? v() : v;
  const rows = sc => sc.body.items.map(r => r.cells.map(c => { const d = c.def; return d.fmt && d.value ? d.fmt(d.value()) : val(d.label); }));
  const want = { cinematic: [["Cinematic Speed: Normal"], ["Cinematic Camera: ON", "Cinematic Style: Film"], ["Cinematic Hotbar: ON"]],
    freecam: [["Free Cam Speed: Normal"], ["Free Cam: ON", "Free Cam Noclip: ON"], ["Free Cam Lock: Follow"]],
    freelock: [["Camera Distance: 2.0 blocks"], ["360 Rotation: OFF", "Free Lock: ON"]],
    screenshot: [["F2 Screenshot: ON", "Screenshot HUD: Show"], ["Screenshot Size: 720p"]],
    zoom: [["Max Zoom: 16x"], ["Zoom Sensitivity: Game Default", "Pinch Zoom: ON"], ["Custom Sensitivity: 50%"], ["Zoom In Animation: Smooth", "Zoom Out Animation: Smooth"]] };
  for (const k of Object.keys(PAGES)) {
    const { sc, tx } = mk(ControlsPageScreen, k);
    ok(JSON.stringify(rows(sc)) === JSON.stringify(want[k]), "halaman " + k + " berisi: " + rows(sc).map(r => r.join(" | ")).join(" / "));
    sc.foot.items[0].cells[0].def.onClick();
    ok(tx.screens.replaced.at(-1) === "controls", "halaman " + k + ": Done kembali ke Controls");
  }
  const { sc: msc, tx: mtx } = mk(ControlsScreen), mrows = rows(msc);
  ok(mrows.some(r => r.join() === "Cinematic Camera...,Free Camera...") && mrows.some(r => r.join() === "Screenshot...,Zoom..."), "layar Controls: empat link halaman (berpasangan)");
  const link = lbl => msc.body.items.flatMap(r => r.cells).find(c => val(c.def.label) === lbl);
  link("Free Camera...").def.onClick(); link("Screenshot...").def.onClick(); link("Cinematic Camera...").def.onClick(); link("Zoom...").def.onClick();
  ok(mtx.screens.replaced.join() === "controls-freecam,controls-screenshot,controls-cinematic,controls-zoom", "ketuk link membuka screen halaman yang benar");
  { const { sc: p1, tx: t1 } = mk(ControlsPageScreen, "cinematic"); const hot = () => p1.body.items[2].cells[0];
    ok(hot().enabled === true, "Cinematic Hotbar aktif di gaya Film");
    p1.body.items[1].cells[1].def.onClick(); ok(t1.options.controls.cinematicStyle === "vanilla" && hot().enabled === false, "ketuk Style -> Vanilla: Cinematic Hotbar langsung terkunci (halaman refresh)"); }
  const { ScreenRegistry } = await import(P + "core/screen/screen-registry.js");
  await import(P + "screens/index.js");
  ok(Object.keys(PAGES).every(k => ScreenRegistry.get(PAGES[k].screen) && ScreenRegistry.get(PAGES[k].screen).pausesGame === true), "screen halaman terdaftar di ScreenRegistry (pausesGame)");
}
console.log(fails ? "GAGAL " + fails : "SEMUA LULUS");
process.exit(fails ? 1 : 0);
