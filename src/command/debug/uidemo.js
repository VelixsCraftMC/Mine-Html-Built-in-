const MODES = ["bottom", "top", "none"];

// /uidemo [bottom|top|none]: membuka screen contoh template UI (screens/ui-demo) dengan letak footer yang dipilih
export default {
  id: "uidemo",
  category: "debug",
  description: "Buka screen contoh template UI",
  usage: "/uidemo [bottom|top|none]",
  suggest: ({ tokens }) => (tokens.length ? [] : MODES),
  run({ ctx, chat, args }) {
    const a = String(args || "").trim().toLowerCase() || "bottom";
    if (!MODES.includes(a)) return chat.system("Pemakaian: /uidemo [bottom|top|none]", "red");
    ctx.screens.push("ui-demo", { footer: a });
  }
};
