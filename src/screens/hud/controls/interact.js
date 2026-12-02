// Interact (tap = pasang blok / buka chest, sama seperti klik kanan). Di kiri tombol Attack.
export default {
  id: "interact",
  icon: "interact",
  anchor: "bottom-right",
  offset: [-2.75, -3.5],
  size: 1.5,
  isVisible: ({ options }) => options.controls.actionButtons,
  onDown: ({ touch }) => touch.queueAttack()
};
