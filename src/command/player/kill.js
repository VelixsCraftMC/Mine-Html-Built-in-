import { argument } from "../syntax.js";
import { entitiesArg, resolveEntities } from "../arg-types.js";

// Mati ("Steve was killed"): pemain = animasi roboh + layar You Died!; mob = roboh lalu asap (MobStore.kill).
// Respawn mengembalikan pemain ke titik awal (hotbar tetap).
function kill({ ctx, chat }, targets) {
  let n = 0, player = false;
  for (const t of targets) {
    if (t.kind === "player") {
      if (!ctx.death.kill("genericKill")) continue; // sudah mati
      player = true; n++;
    } else {
      ctx.mobs.kill(t.mob);
      n++;
    }
  }
  if (n === 0) return;
  if (player && n === 1) chat.system(`Killed ${ctx.options.playerName}`, "white");
  else chat.system(n === 1 ? "Killed 1 entity" : `Killed ${n} entities`, "white");
}

// /kill  |  /kill <targets>   (targets = @e, @e[type=chicken], @s, @p, @a, @r, atau nama pemain)
export default {
  id: "kill",
  category: "player",
  description: "Kills entities",
  usage: "/kill [<targets>]",
  syntax: [
    argument("targets", entitiesArg(), c => kill(c, resolveEntities(c.ctx, c.values.targets)))
  ],
  exec: c => kill(c, [{ kind: "player" }])
};
