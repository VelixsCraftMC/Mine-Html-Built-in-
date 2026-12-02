import { LayerRegistry } from "../layer-registry.js";
import sky from "./sky.js";
import sun from "./sun.js";
import stars from "./stars.js";
import glow from "./glow.js";
import moon from "./moon.js";
import time from "./time.js";
import clouds from "./clouds.js";
import player from "./player.js";
import nametag from "./nametag.js";
import blocks from "./blocks.js";
import death from "./death.js";
import poof from "./poof.js";
import vitals from "./vitals.js";
import weather from "./weather.js";
import rain from "./rain.js";
import mobs from "./mobs.js";

// Daftar layer dunia bawaan. Layer baru: buat file di folder ini, impor, lalu tambahkan ke array.
LayerRegistry.registerAll([weather, time, sky, glow, stars, sun, moon, clouds, vitals, blocks, mobs, rain, death, player, poof, nametag]);
