import { BlockTypes } from "../blocks/block-types.js";
import { WorldConfig as W } from "../blocks/config.js";
import { hasTouch } from "../../core/platform/device-guard.js";
import { ENTRIES } from "./debug-entries.js";
import { browserName } from "./gl-info.js";
import { gpuLabel } from "../../core/platform/gpu-profile.js";

export const GAME_NAME = "MineHTML 1.0 (WebGL2)";
const FACES = [["north", "negative Z"], ["east", "positive X"], ["south", "positive Z"], ["west", "negative X"]];
const DEG = 180 / Math.PI;
const MB = 1048576;
const f = (n, d) => n.toFixed(d);
const pad2 = n => String(n).padStart(2, "0");

// Arah hadap: yaw game 0 = utara (-Z). Yaw tampilan = konvensi Minecraft (0 = selatan, -180..180).
export function facing(yaw) {
  const i = Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw)) ? (Math.sin(yaw) > 0 ? 1 : 3) : (Math.cos(yaw) > 0 ? 0 : 2);
  let d = (yaw * DEG + 180) % 360;
  if (d >= 180) d -= 360;
  if (d <= -180) d += 360; // rentang (-180, 180], utara = 180 seperti Minecraft
  return { name: FACES[i][0], axis: FACES[i][1], yawDeg: d };
}

const blocksLayer = ctx => (ctx.world && ctx.world.get ? ctx.world.get("blocks") : null);
const mod = n => ((n % W.chunk) + W.chunk) % W.chunk;
const chunkOf = n => Math.floor(n / W.chunk);

// Nilai bersama antar entri, dihitung sekali per penyegaran (hanya bila ada entri yang tampil)
function shared(ctx) {
  const p = ctx.player, L = blocksLayer(ctx);
  const bx = Math.floor(p.pos[0]), by = Math.floor(p.pos[1]), bz = Math.floor(p.pos[2]);
  return { p, c: ctx.camera, t: ctx.time, L, bx, by, bz, face: facing(ctx.camera.yaw) };
}

// Isi tiap entri: (ctx, v = shared, env = { fps: {fps, ms}, gl }) -> array baris (kosong = tidak ada yang ditampilkan).
// Menambah entri baru: tambahkan di debug-entries.js (ENTRIES + profil) lalu satu fungsi di sini dengan kunci yang sama.
const LINES = {
  fps: (ctx, v, e) => [`${e.fps.fps} fps T: ${ctx.video ? ctx.video.fpsLimit : ctx.options.maxFps} ${ctx.video && !ctx.video.vsyncActive ? "" : " (vsync)"}`],
  chunk_render_stats: (ctx, v) => [`C: ${v.L ? v.L.terrain.meshedCount() : 0}/${v.L ? v.L.chunks.loaded : 0} (s) D: ${W.renderDistance}`],
  chunk_generation_stats: () => [`Sim: ${W.simulationDistance} Gen: ${W.chunkDistance}`],
  chunk_source_stats: (ctx, v) => [`Local chunks: ${v.L ? v.L.chunks.loaded : 0} loaded`],
  entity_render_stats: (ctx, v) => {
    const items = v.L ? v.L.drops.items.length : 0;
    return [`E: ${v.L ? v.L.drops.simCount : 0}/${items}, B: 0`, `P: ${v.L ? v.L.particles.count : 0}, T: ${items}`];
  },
  texture_filtering: () => ["Filtering: None"],
  position: (ctx, v) => [`XYZ: ${f(v.p.pos[0], 3)} / ${f(v.p.pos[1], 5)} / ${f(v.p.pos[2], 3)}`],
  block_position: (ctx, v) => [`Block: ${v.bx} ${v.by} ${v.bz}`],
  chunk_position: (ctx, v) => [`Chunk: ${chunkOf(v.bx)} ${chunkOf(v.by)} ${chunkOf(v.bz)}`],
  facing: (ctx, v) => [`Facing: ${v.face.name} (Towards ${v.face.axis}) (${f(v.face.yawDeg, 1)} / ${f(v.c.pitch * DEG, 1)})`],
  section_relative: (ctx, v) => [`Section-relative: ${pad2(mod(v.bx))} ${pad2(mod(v.by))} ${pad2(mod(v.bz))}`],
  light: (ctx, v) => {
    const sky = v.L ? v.L.light.level(v.bx, Math.floor(v.p.pos[1] + v.p.eye), v.bz) : 15;
    return [`Client Light: ${sky} (${sky} sky, 0 block)`];
  },
  heightmap: (ctx, v) => {
    const s = v.L ? v.L.grid.surfaceY(v.bx, v.bz) : 0;
    return [`CH S: ${s} M: ${s}`];
  },
  biome: () => ["Biome: minecraft:plains"],
  day_count: (ctx, v) => [`Local Difficulty: 0.00 // 0.00 (Day ${v.t.day})`],
  game_time: (ctx, v) => [`Time: ${v.t.clockText()} (${Math.floor(v.t.timeOfDay)}) Moon: ${v.t.moonName}`],
  movement: (ctx, v) => [`Movement: ${v.p.flying ? "flying" : v.p.onGround ? "ground" : "air"}${v.p.sneaking ? ", sneaking" : ""}${v.p.sprinting ? ", sprinting" : ""}`],
  debug_hints: ctx => {
    if (hasTouch()) return ["To edit: hold the F3 button"];
    const kb = ctx.keybinds, a = kb && kb.text("debug"), b = kb && kb.text("debugOptions");
    return [a && b && a !== "None" && b !== "None" ? `To edit: press [${a}+${b}]` : "To edit: hold the Debug key"];
  },

  game_version: () => [GAME_NAME],
  browser: () => [`Browser: ${browserName()}`],
  terrain_rendering: () => ["Terrain Rendering: chunk mesh"],
  server_info: (ctx, v, e) => [`Local world @ ${f(e.fps.ms, 1)}/50.0 ms`],
  memory: () => {
    const m = performance && performance.memory;
    return m ? [`Mem: ${Math.round(m.usedJSHeapSize * 100 / m.jsHeapSizeLimit)}% ${Math.round(m.usedJSHeapSize / MB)}/${Math.round(m.jsHeapSizeLimit / MB)}MB`] : [];
  },
  detailed_memory: () => {
    const m = performance && performance.memory;
    return m ? [`Allocated: ${Math.round(m.totalJSHeapSize * 100 / m.jsHeapSizeLimit)}% ${Math.round(m.totalJSHeapSize / MB)}MB`] : [];
  },
  cpu: () => [`CPU: ${navigator.hardwareConcurrency || "?"}x ${navigator.platform || ""}`.trim()],
  display: (ctx, v, e) => {
    const dpr = window.devicePixelRatio || 1;
    return [`Display: ${Math.round(innerWidth * dpr)}x${Math.round(innerHeight * dpr)} (${e.gl.vendor})`];
  },
  window: () => [`Window: ${innerWidth}x${innerHeight} (${+(window.devicePixelRatio || 1).toFixed(2)}x pixel density)`],
  gpu_info: (ctx, v, e) => [e.gl.renderer, e.gl.version, gpuLabel(ctx.gpu)],
  looking_at_block: (ctx, v) => {
    const hit = v.L && v.L.interaction ? v.L.interaction.target : null;
    if (!hit) return [];
    const def = BlockTypes.get(v.L.grid.get(hit.x, hit.y, hit.z));
    return [`Targeted Block: ${hit.x}, ${hit.y}, ${hit.z}`, def ? "minecraft:" + def.id : "?"];
  }
};

// Kolom kiri dan kanan F3 sesuai pengaturan ctx.debug. env = { fps: { fps, ms }, gl: hasil readGlInfo }. Murni, tanpa DOM.
export function collectLines(ctx, env) {
  const dbg = ctx.debug, out = { left: [], right: [] };
  let v = null;
  for (let i = 0; i < ENTRIES.length; i++) {
    const e = ENTRIES[i];
    if (!dbg.shows(e.id) || !LINES[e.id]) continue;
    const lines = LINES[e.id](ctx, v || (v = shared(ctx)), env);
    if (!lines.length) continue;
    const col = out[e.side];
    if (e.gap && col.length && col[col.length - 1] !== "") col.push("");
    for (let j = 0; j < lines.length; j++) col.push(lines[j]);
  }
  return out;
}
