import { CreativeTabs } from "../creative-tabs.js";
import natural from "./natural.js";
import search from "./search.js";
import survival from "./survival.js";

// Daftar tab bawaan. Tab baru: buat file di folder ini, impor, lalu tambahkan ke array.
CreativeTabs.registerAll([natural, search, survival]);
