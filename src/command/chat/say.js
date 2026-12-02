import { argument } from "../syntax.js";
import { greedyArg } from "../arg-types.js";

// /say <message>: pesan ke semua pemain, format Java: [Nama] pesan
export default {
  id: "say",
  category: "chat",
  description: "Displays a message to multiple players",
  usage: "/say <message>",
  syntax: [
    argument("message", greedyArg(), ({ ctx, chat, values }) => chat.add([{ text: `[${ctx.options.playerName}] ${values.message}`, color: "white" }]))
  ]
};
