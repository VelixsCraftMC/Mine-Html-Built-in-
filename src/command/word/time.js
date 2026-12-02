import { TimeConfig } from "../../features/time/config.js";
import { literal, argument, CommandError } from "../syntax.js";
import { timeArg, resourceArg } from "../arg-types.js";

const CLOCK = "minecraft:overworld";
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const markers = () => Object.keys(TimeConfig.presets); // penanda waktu = TimeConfig.presets (tambah baris di sana untuk penanda baru)
const say = (chat, text) => chat.system(text, "white");

function setTime({ ctx, chat }, ticks) {
  ctx.time.set(ticks);
  say(chat, `Set the time to ${Math.floor(ctx.time.timeOfDay)}`);
}

// Query: tambah satu literal di sini untuk jenis query baru
const query = (name, read) => literal(name, ({ ctx, chat }) => say(chat, read(ctx.time)));

// /time set <time> | <marker>   /time add <time>   /time query <daytime|gametime|day|moon>
// <time> = angka + satuan opsional: 5d (hari), 10s (detik), 100t atau 100 (tick). <marker> = day, noon, night, ... (minecraft:day).
export default {
  id: "time",
  category: "word",
  description: "Change or query the world's game time",
  usage: "/time (set <time|marker> | add <time> | query <daytime|gametime|day|moon>)",
  syntax: [
    literal("set",
      argument("time", timeArg(), c => setTime(c, c.values.time)),
      argument("marker", resourceArg(markers), c => {
        const id = c.values.marker, key = id.slice(10);
        if (!id.startsWith("minecraft:") || !hasOwn(TimeConfig.presets, key)) throw new CommandError(`Time marker ${id} does not exist for clock ${CLOCK}`);
        setTime(c, TimeConfig.presets[key]);
      })
    ),
    literal("add",
      argument("time", timeArg(), ({ ctx, chat, values }) => {
        ctx.time.add(values.time);
        say(chat, `Set the time to ${Math.floor(ctx.time.timeOfDay)}`);
      })
    ),
    literal("query",
      query("daytime", w => `The time is ${Math.floor(w.timeOfDay)}`),
      query("gametime", w => `The time is ${Math.floor(w.total)}`),
      query("day", w => `The time is ${w.day}`),
      query("moon", w => `The moon phase is ${w.moonName}`)
    )
  ]
};
