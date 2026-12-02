export default {
  id: "clear",
  category: "chat",
  description: "Hapus riwayat chat",
  usage: "/clear",
  run: ({ chat }) => chat.clear()
};
