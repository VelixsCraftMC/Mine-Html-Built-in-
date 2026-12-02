import { CARGO_VERSION } from "../../cargo/cargo-api.js";
import { modCounts } from "../../core/mods/mod-registry.js";
import { modsCommand } from "./mods-command.js";

// Mod bawaan "cargo-api" (assets/mods/cargo-api.hm): menambah command /mods dan placeholder %cargo:version%, %mods:count%, %mods:loaded%.
// Inti CargoApi sendiri ada di src/cargo (dimuat sebelum mod mana pun); mod ini contoh paling ringkas pemakaian cargo.register.
export default {
  onLoad(cargo) {
    cargo.register("command", modsCommand);
    cargo.placeholder("cargo:version", () => CARGO_VERSION);
    cargo.placeholder("mods:count", () => modCounts().total);
    cargo.placeholder("mods:loaded", () => modCounts().loaded);
  }
};
