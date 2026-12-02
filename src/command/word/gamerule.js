import { literal, argument, CommandError } from "../syntax.js";
import { integerArg, boolArg } from "../arg-types.js";

const layerOf = ctx => {
  const l = ctx.world.get("blocks");
  if (!l || !l.spread) throw new CommandError("The world is not loaded");
  return l.spread;
};

// /gamerule randomTickSpeed [<n>]: berapa sel acak per section per tick yang kena random tick (bawaan 3, sama dengan Minecraft Java).
// Makin besar, rumput menjalar/mati makin cepat. 0 = berhenti. Nilai kembali ke bawaan saat game dimuat ulang.
export default {
  id: "gamerule",
  category: "word",
  description: "Sets or queries a game rule value",
  usage: "/gamerule (randomTickSpeed|doWeatherCycle) [<value>]",
  syntax: [
    literal("randomTickSpeed",
      ({ ctx, chat }) => chat.system(`Gamerule randomTickSpeed is currently set to: ${layerOf(ctx).speed}`, "white"),
      argument("value", integerArg(0, 4096), ({ ctx, chat, values }) => {
        layerOf(ctx).speed = values.value;
        chat.system(`Gamerule randomTickSpeed is now set to: ${values.value}`, "white");
      })
    ),
    // /gamerule doWeatherCycle [true|false]: hujan berganti sendiri secara acak (bawaan true). false = cuaca beku seperti sekarang.
    literal("doWeatherCycle",
      ({ ctx, chat }) => chat.system(`Gamerule doWeatherCycle is currently set to: ${ctx.weather.cycle}`, "white"),
      argument("value", boolArg(), ({ ctx, chat, values }) => {
        ctx.weather.cycle = values.value;
        chat.system(`Gamerule doWeatherCycle is now set to: ${values.value}`, "white");
      })
    )
  ]
};
