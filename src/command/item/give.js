import { BlockTypes } from "../../features/blocks/block-types.js";
import { literal, argument, CommandError } from "../syntax.js";
import { playersArg, itemArg, integerArg, resolvePlayers } from "../arg-types.js";

const MAX_STACK = 64;                 // sama dengan Inventory/ItemDrops
const MAX_STACKS = 100;               // Java: maksimal 100 tumpukan per perintah give
const names = () => BlockTypes.defs.filter(Boolean).map(d => d.id); // item yang ada = semua blok terdaftar

function give({ ctx, chat, values }) {
  const players = resolvePlayers(ctx, values.targets);
  const id = values.item.slice(10), def = BlockTypes.get(BlockTypes.idOf(id));
  const count = values.count === undefined ? 1 : values.count, num = def.numId;
  if (count > MAX_STACK * MAX_STACKS) throw new CommandError(`Can't give more than ${MAX_STACK * MAX_STACKS} of [${def.name}]`);
  const inv = ctx.inventory, p = ctx.player.pos;
  const drops = ctx.world.get("blocks") && ctx.world.get("blocks").drops;
  let left = inv.add(num, count); // yang tak muat di hotbar dijatuhkan di dekat pemain (seperti Java)
  while (left > 0 && drops) {
    const n = Math.min(left, MAX_STACK);
    drops.spawn(Math.floor(p[0]), Math.floor(p[1] + 1), Math.floor(p[2]), num, n);
    left -= n;
  }
  const who = players.length === 1 ? players[0] : `${players.length} players`;
  chat.system(`Gave ${count} [${def.name}] to ${who}`, "white");
}

// /give <targets> <item> [<count>] seperti Minecraft Java. Item = semua blok di assets/blockstate (minecraft:dirt, grass_block).
export default {
  id: "give",
  category: "item",
  description: "Gives an item to one or more players",
  usage: "/give <targets> <item> [<count>]",
  syntax: [
    argument("targets", playersArg(),
      argument("item", itemArg(names),
        give,
        argument("count", integerArg(1), give)
      )
    )
  ]
};
