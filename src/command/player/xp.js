import { literal, argument, CommandError } from "../syntax.js";
import { playersArg, integerArg, resolvePlayers } from "../arg-types.js";

const unit = (n, kind) => `experience ${kind === "levels" ? (n === 1 ? "level" : "levels") : (n === 1 ? "point" : "points")}`;

function add({ ctx, chat, values }, kind) {
  const who = resolvePlayers(ctx, values.targets)[0], xp = ctx.vitals.xp, n = values.amount;
  if (kind === "levels") xp.addLevels(n); else xp.addPoints(n);
  chat.system(`Gave ${n} ${unit(n, kind)} to ${who}`, "white");
}

function set({ ctx, chat, values }, kind) {
  const who = resolvePlayers(ctx, values.targets)[0], xp = ctx.vitals.xp, n = values.amount;
  if (kind === "levels") xp.setLevel(n);
  else if (!xp.setPoints(n)) throw new CommandError(`Unable to set experience points on ${who}: the value must be lower than the points needed for the next level`);
  chat.system(`Set ${kind === "levels" ? "experience levels" : "experience points"} on ${who} to ${n}`, "white");
}

function query({ ctx, chat, values }, kind) {
  const who = resolvePlayers(ctx, values.targets)[0], xp = ctx.vitals.xp, n = kind === "levels" ? xp.level : xp.points;
  chat.system(`${who} has ${n} ${unit(n, kind)}`, "white");
}

const bind = (fn, kind) => c => fn(c, kind);

// /xp add <targets> <amount> [points|levels]  |  /xp set <targets> <amount> [points|levels]  |  /xp query <targets> (points|levels)
// Mengisi XP bar Survival (ctx.vitals.xp). Seperti Minecraft Java: tanpa satuan = points; set tidak boleh negatif.
export default {
  id: "xp",
  aliases: ["experience"],
  category: "player",
  description: "Adds or removes player experience",
  usage: "/xp (add|set|query) <targets> ...",
  syntax: [
    literal("add", argument("targets", playersArg(),
      argument("amount", integerArg(), bind(add, "points"),
        literal("points", bind(add, "points")), literal("levels", bind(add, "levels"))))),
    literal("set", argument("targets", playersArg(),
      argument("amount", integerArg(0), bind(set, "points"),
        literal("points", bind(set, "points")), literal("levels", bind(set, "levels"))))),
    literal("query", argument("targets", playersArg(),
      literal("points", bind(query, "points")), literal("levels", bind(query, "levels"))))
  ]
};
