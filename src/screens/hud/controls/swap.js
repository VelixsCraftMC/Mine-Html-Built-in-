// Tukar item Mainhand dengan tangan kiri (sama dengan ketuk 2x slot hotbar). Tampil hanya bila Mainhand berisi; di kanan drop (inventory, drop, swap berderet rapat).
export default {
  id: "swap",
  icon: "swap",
  anchor: "bottom-center",
  hb: true,
  marginPx: 0,
  offset: [2.25, 0],
  isVisible: ({ inventory, options }) => options.controls.swapButton && options.controls.offhandSlot && !!inventory.selectedBlock(),   // + layar Controls (mati bila Offhand Slot OFF)
  onUp: ({ inventory, player }) => { if (!player.spectator && !player.dead) inventory.swapOffhand(); }
};
