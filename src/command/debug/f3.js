// Layar F3 (debug). /f3 = nyala/mati; /f3 on | off. Di komputer: tombol F3.
export default {
  id: "f3",
  category: "debug",
  aliases: ["debug"],
  description: "Tampilkan layar debug (F3)",
  usage: "/f3 [on|off]",
  suggest: ({ tokens }) => (tokens.length ? [] : ["on", "off"]),
  run({ ctx, chat, args }) {
    const a = args.toLowerCase();
    if (a && a !== "on" && a !== "off") return chat.system("Pemakaian: /f3 [on|off]", "red");
    const on = a ? ctx.debug.set(a === "on") : ctx.debug.toggle();
    chat.system(on ? "Layar F3 dinyalakan" : "Layar F3 dimatikan", "yellow");
  }
};
