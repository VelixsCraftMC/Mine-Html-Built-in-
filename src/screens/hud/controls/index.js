import { ControlRegistry } from "../control-registry.js";
import dpad from "./dpad.js";
import analog from "./analog.js";
import sneak from "./sneak.js";
import jump from "./jump.js";
import hotbar from "./hotbar.js";
import vitals from "./vitals.js";
import itemName from "./item-name.js";
import titleBar from "./title-bar.js";
import inventory from "./inventory.js";
import swap from "./swap.js";
import descend from "./descend.js";
import pick from "./pick.js";
import attack from "./attack.js";
import interact from "./interact.js";
import zoom from "./zoom.js";
import topBar from "./top-bar.js";
import drop from "./drop.js";
import chatFeed from "./chat-feed.js";
import debug from "./debug.js";
import pauseKey from "./pause-key.js";
import crosshair from "./crosshair.js";

// Daftar tombol bawaan. Tombol baru: buat file di folder ini, impor, lalu tambahkan ke array. Hotbar harus sebelum tombol ber-hb (inventory, drop, swap).
ControlRegistry.registerAll([dpad, ...analog, sneak, jump, descend, pick, attack, interact, zoom, ...topBar, hotbar, vitals, itemName, titleBar, inventory, drop, swap, chatFeed, debug, pauseKey, crosshair]);
