import { BlockTypes } from "../../features/blocks/block-types.js";
import { literal, argument, CommandError } from "../syntax.js";
import { coordArg, itemArg } from "../arg-types.js";

const names = () => ["air", ...BlockTypes.defs.filter(Boolean).map(d => d.id)];
const cell = (c, base) => Math.floor(c.rel ? base + c.v : c.v);

function setBlock({ ctx, chat, values }, mode) {
  const layer = ctx.world.get("blocks"), p = ctx.player.pos;
  if (!layer) throw new CommandError("That position is not loaded");
  const x = cell(values.x, p[0]), y = cell(values.y, p[1]), z = cell(values.z, p[2]);
  if (!layer.grid.inRange(x, y, z)) throw new CommandError("That position is not loaded");
  const id = values.block.slice(10) === "air" ? 0 : BlockTypes.idOf(values.block.slice(10));
  const old = layer.grid.get(x, y, z);
  if (mode === "keep" && old !== 0) throw new CommandError("Could not set the block");
  if (!layer.grid.set(x, y, z, id)) throw new CommandError("Could not set the block");
  chat.system(`Changed the block at ${x}, ${y}, ${z}`, "white");
}

const mode = name => literal(name, c => setBlock(c, name));

// /setblock <x> <y> <z> <block> [replace|keep|destroy]   (koordinat boleh relatif: ~ ~ ~-1)
export default {
  id: "setblock",
  category: "word",
  description: "Changes a block to another block",
  usage: "/setblock <x> <y> <z> <block> [replace|keep|destroy]",
  syntax: [
    argument("x", coordArg(), argument("y", coordArg(), argument("z", coordArg(),
      argument("block", itemArg(names, "block type"), c => setBlock(c, "replace"), mode("replace"), mode("keep"), mode("destroy"))
    )))
  ]
};
