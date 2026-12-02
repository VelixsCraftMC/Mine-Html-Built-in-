export default {
  id: "me",
  category: "chat",
  description: "Pesan aksi",
  usage: "/me <teks>",
  run({ chat, args }) {
    if (!args) return chat.system("Pemakaian: /me <teks>", "red");
    chat.add([{ text: `* ${chat.name} ${args}`, color: "white" }]);
  }
};
