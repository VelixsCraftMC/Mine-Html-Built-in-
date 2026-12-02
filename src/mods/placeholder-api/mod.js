import { BUILTIN } from "./builtin.js";
import { papiCommand } from "./papi-command.js";

// Mod bawaan "placeholder-api" (assets/mods/placeholder-api.hm): memasang placeholder bawaan dan command /papi.
// Mesin teksnya ada di src/features/placeholders (placeholder-registry, text-tags, format-text).
export default {
  onLoad(cargo) {
    for (const [id, fn] of BUILTIN) cargo.placeholder(id, fn);
    cargo.register("command", papiCommand);
  }
};
