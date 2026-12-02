import { ModRegistry, modCounts } from "../../core/mods/mod-registry.js";

const STATE_COLOR = { loaded: "green", error: "red", pending: "yellow", disabled: "gray" };

// /mods              daftar mod (hijau = termuat, merah = gagal)
// /mods open         membuka layar Mods
// /mods files        membuka File Manager (jendela mengambang) di folder game
// /mods info <id>    detail satu mod
export const modsCommand = {
  id: "mods",
  category: "mods",
  description: "Lists installed mods or opens the Mods screen",
  usage: "/mods [open | files | info <id>]",
  suggest: ({ tokens }) => (tokens.length === 0 ? ["open", "files", "info"] : tokens[0] === "info" && tokens.length === 1 ? ModRegistry.list().map(m => m.id) : []),
  run({ ctx, chat, args }) {
    const [sub, id] = String(args || "").trim().split(/\s+/);
    if (sub === "open") return ctx.screens.push("mods");
    if (sub === "files") return ctx.screens.replace("files", { path: "mods" });
    if (sub === "info") {
      const m = ModRegistry.get(id);
      if (!m) return chat.system(`Unknown mod: ${id || ""}`, "red");
      chat.system(`${m.name} ${m.version} [${m.id}]${m.builtin ? " (built-in)" : ""}`, STATE_COLOR[m.state] || "white");
      if (m.authors.length) chat.system(`By ${m.authors.join(", ")}`, "gray");
      return m.state === "error" ? chat.system(`Failed to load: ${m.error}`, "red") : undefined;
    }
    const c = modCounts();
    chat.system(`Mods (${c.loaded}/${c.total} loaded):`, "yellow");
    for (const m of ModRegistry.list()) chat.system(`- ${m.name} ${m.version}`, STATE_COLOR[m.state] || "white");
  }
};
