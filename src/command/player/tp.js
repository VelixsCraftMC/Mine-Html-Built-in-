import { argument } from "../syntax.js";
import { entitiesArg, coordArg, resolveCoord, resolveEntities } from "../arg-types.js";

// Memindahkan pemain dan/atau mob ke (x, y, z). Pemain: posisi + kecepatan nol. Mob: langsung dipindah tanpa interpolasi.
function teleport({ ctx, chat, values }, targets) {
  const p = ctx.player, v = values;
  const x = resolveCoord(v.x, p.pos[0], true), y = resolveCoord(v.y, p.pos[1]), z = resolveCoord(v.z, p.pos[2], true);
  const where = `${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
  for (const t of targets) {
    if (t.kind === "player") {
      p.pos[0] = x; p.pos[1] = y; p.pos[2] = z;
      p.vel[0] = p.vel[1] = p.vel[2] = 0;
    } else {
      ctx.mobs.teleport(t.mob, x, y, z);
    }
  }
  if (targets.length === 1 && targets[0].kind === "player") chat.system(`Teleported ${ctx.options.playerName} to ${where}`, "white");
  else chat.system(`Teleported ${targets.length === 1 ? "1 entity" : targets.length + " entities"} to ${where}`, "white");
}

const xyz = run => argument("x", coordArg(), argument("y", coordArg(), argument("z", coordArg(), run)));

// /tp <x> <y> <z>  |  /tp <targets> <x> <y> <z>   (targets = @e, @e[type=chicken], nama pemain; koordinat boleh relatif: ~ ~5 ~)
export default {
  id: "tp",
  aliases: ["teleport"],
  category: "player",
  description: "Teleports entities",
  usage: "/tp [<targets>] <x> <y> <z>",
  syntax: [
    xyz(c => teleport(c, [{ kind: "player" }])),
    argument("targets", entitiesArg(), xyz(c => teleport(c, resolveEntities(c.ctx, c.values.targets))))
  ]
};
