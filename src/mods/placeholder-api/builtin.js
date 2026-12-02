// Placeholder bawaan: [id, handler(ctx, argumen)]. Argumen opsional, mis. %player:x 2% = dua angka di belakang koma.
const num = (v, arg) => (Number.isFinite(v) ? v.toFixed(arg === "" ? 1 : Math.max(0, Math.min(6, parseInt(arg, 10) || 0))) : "?");

export const BUILTIN = Object.freeze([
  ["game:name", () => "MineHTML"],
  ["player:name", ctx => ctx.chat.name],
  ["player:x", (ctx, a) => num(ctx.player.pos[0], a)],
  ["player:y", (ctx, a) => num(ctx.player.pos[1], a)],
  ["player:z", (ctx, a) => num(ctx.player.pos[2], a)],
  ["player:pos", (ctx, a) => ctx.player.pos.slice(0, 3).map(v => num(v, a)).join(" ")],
  ["world:day", ctx => ctx.time.day],
  ["world:time", ctx => ctx.time.clockText()]
]);
