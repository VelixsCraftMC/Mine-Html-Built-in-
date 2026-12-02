import { literal, CommandError } from "../syntax.js";
import { MobTypes } from "../../features/mobs/index.js";

function summon({ ctx, chat }, id, baby) {
  if (!ctx.mobs) throw new CommandError("Mobs are not available");
  const p = ctx.player.pos, yaw = ctx.camera.yaw;
  // 2 blok di depan pemain (arah pandang), di ketinggian kaki pemain
  const m = ctx.mobs.spawn(id, p[0] + Math.sin(yaw) * 2, p[1], p[2] - Math.cos(yaw) * 2, { baby, yaw: yaw + Math.PI });
  chat.system(`Summoned new ${baby ? "Baby " : ""}${m.type.name}`, "white");
}

const mob = t => literal(t.id, c => summon(c, t.id, false), literal("baby", c => summon(c, t.id, true)));

// /summon <mob> [baby]: memunculkan mob 2 blok di depan pemain (jenis mob = semua yang terdaftar di MobTypes)
export default {
  id: "summon",
  category: "entity",
  description: "Summons a mob in front of you",
  usage: "/summon <mob> [baby]",
  syntax: MobTypes.list().map(mob)
};
