import { CommandRegistry, findCommand } from "../command-registry.js";

// /help = daftar per kategori; /help <perintah> = pemakaian satu perintah
export default {
  id: "help",
  category: "chat",
  description: "Daftar perintah",
  usage: "/help [perintah]",
  suggest: ({ tokens }) => (tokens.length ? [] : CommandRegistry.list().map(c => c.id)),
  run({ chat, args }) {
    if (args) {
      const c = findCommand(args.replace(/^\//, ""));
      if (!c) return chat.system(`Perintah tidak dikenal: ${args}`, "red");
      chat.system(c.usage || `/${c.id}`, "yellow");
      return chat.system(c.description || "", "gray");
    }
    const groups = new Map();
    for (const c of CommandRegistry.list()) {
      const k = c.category || "lainnya";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push("/" + c.id);
    }
    for (const [k, names] of groups) chat.system(`${k}: ${names.join(", ")}`, "yellow");
  }
};
