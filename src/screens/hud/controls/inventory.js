// Buka inventory kreatif: menempel di kanan hotbar. Dibuka saat jari diangkat.
// Spectator, pemain mati, dan Survival (Survival Inventory belum tersedia) tidak membukanya.
export default {
  id: "inventory",
  icon: "inventory",
  anchor: "bottom-center",
  hb: true,
  marginPx: 0,
  offset: [0.25, 0],
  onUp: ({ screens, player }) => {
    if (player.spectator || player.dead || player.noInventory || ["inventory", "container", "chat", "sleep", "death"].some(s => screens.has(s))) return;
    screens.push("inventory");
  }
};
