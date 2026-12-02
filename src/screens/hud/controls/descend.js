// Turun saat terbang: menempel di bawah tombol naik, ukuran sama , hanya tampil saat terbang. Tap 2x = berhenti terbang.
export default {
  id: "descend",
  icon: "flyingdescend",
  anchor: "bottom-right",
  offset: [-1, -0.25],
  size: 1.5,
  onDown: ({ move }) => move.pressDown(),
  onUp: ({ move }) => move.releaseDown(),
  isVisible: ({ player }) => player.flying
};
