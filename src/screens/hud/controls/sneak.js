// Jongkok (toggle): sel tengah d-pad; pada mode Analog tepat di atas joystick. Disembunyikan saat terbang (turun = tombol flyingdescend).
export default {
  id: "sneak",
  icon: "sneak",
  anchor: "bottom-left",
  offset: [1.5, -1.5],
  size: 1.5,
  at: { analog: { offset: [1.5, -3.9] }, analogFixed: { offset: [1.5, -3.9] } },
  onDown: ({ move }) => move.toggleSneak(),
  isPressed: ({ move }) => move.sneak,
  isVisible: ({ player }) => !player.flying
};
