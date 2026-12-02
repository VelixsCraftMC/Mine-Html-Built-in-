// Lompat di kanan, sejajar tengah d-pad (tahan = naik saat terbang). Tap 2x = terbang; saat terbang jadi tombol naik, tap 2x lagi = berhenti terbang.
export default {
  id: "jump",
  icon: "jump",
  alt: "flyingascend",
  altWhen: ({ player }) => player.flying,
  anchor: "bottom-right",
  offset: [-1, -1.75],
  size: 1.5,
  onDown: ({ move }) => move.pressJump(),
  onUp: ({ move }) => move.releaseJump(),
  isPressed: ({ move }) => move.jump
};
