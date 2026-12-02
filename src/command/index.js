import { CommandRegistry } from "./command-registry.js";
import help from "./chat/help.js";
import clear from "./chat/clear.js";
import me from "./chat/me.js";
import time from "./word/time.js";
import f3 from "./debug/f3.js";
import give from "./item/give.js";
import summon from "./entity/summon.js";
import tp from "./player/tp.js";
import kill from "./player/kill.js";
import say from "./chat/say.js";
import setblock from "./word/setblock.js";
import gamerule from "./word/gamerule.js";
import gamemode from "./player/gamemode.js";
import xp from "./player/xp.js";
import weather from "./word/weather.js";
import uidemo from "./debug/uidemo.js";

// Daftar command bawaan. Command baru: buat file di folder kategorinya (chat/, word/, atau folder baru),
// impor di sini, lalu tambahkan ke array.
CommandRegistry.registerAll([help, clear, me, say, time, setblock, f3, give, summon, tp, kill, gamemode, gamerule, xp, weather, uidemo]);
