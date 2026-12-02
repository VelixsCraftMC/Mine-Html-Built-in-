import { literal, argument, CommandError } from "../syntax.js";
import { timeArg } from "../arg-types.js";

const MAX_TICKS = 1000000;
const say = (chat, text) => chat.system(text, "white");

// Durasi opsional (angka + d/s/t seperti /time); kosong = lama acak Minecraft (hujan 12000-23999 tick, cerah 12000-179999 tick)
function duration(c) {
  const v = c.values.duration;
  if (v < 1) throw new CommandError(`Integer must not be less than 1, found ${v}`);
  if (v > MAX_TICKS) throw new CommandError(`Integer must not be more than ${MAX_TICKS}, found ${v}`);
  return v;
}

// Satu cabang per jenis cuaca; petir (thunder) menyusul: tambah satu pemanggilan weatherNode(...) di sini
const weatherNode = (name, apply) => literal(name,
  c => { apply(c.ctx.weather, null); say(c.chat, `Set the weather to ${name}`); },
  argument("duration", timeArg(), c => { apply(c.ctx.weather, duration(c)); say(c.chat, `Set the weather to ${name} for ${c.values.duration} ticks`); })
);

// /weather clear [<duration>]   /weather rain [<duration>]
// Hujan menyala/padam bertahap 5 detik (tingkat hujan +-0,01 per tick). Siklus alami bisa dimatikan: /gamerule doWeatherCycle false.
export default {
  id: "weather",
  category: "word",
  description: "Sets the weather",
  usage: "/weather (clear|rain) [<duration>]",
  syntax: [
    weatherNode("clear", (w, t) => w.setClear(t)),
    weatherNode("rain", (w, t) => w.setRain(t))
  ]
};
