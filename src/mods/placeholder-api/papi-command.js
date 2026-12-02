import { Placeholders } from "../../features/placeholders/placeholder-registry.js";
import { formatText } from "../../features/placeholders/format-text.js";

// /papi list           semua placeholder terdaftar
// /papi parse <teks>   tampilkan teks setelah placeholder dan tag warna diproses (seperti /papi parse di Fabric)
export const papiCommand = {
  id: "papi",
  category: "mods",
  description: "Lists placeholders or previews formatted text",
  usage: "/papi (list | parse <text>)",
  suggest: ({ tokens }) => (tokens.length === 0 ? ["list", "parse"] : []),
  run({ ctx, chat, args }) {
    const text = String(args || "").trim();
    if (text === "list") return chat.system(Placeholders.list().map(id => `%${id}%`).join(" "), "aqua");
    if (text.startsWith("parse ") && text.length > 6) return chat.add(formatText(text.slice(6), ctx));
    chat.system("Usage: /papi (list | parse <text>)", "red");
  }
};
