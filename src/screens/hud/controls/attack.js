// Attack (tahan = hancurkan, sama seperti klik kiri). Di atas tombol lompat. Tampil bila Controls > Attack / Interact Buttons ON.
export default {
  id: "attack",
  icon: "attack",
  anchor: "bottom-right",
  offset: [-1, -3.5],
  size: 1.5,
  isVisible: ({ options }) => options.controls.actionButtons,
  onDown: ({ touch }) => touch.setButton(true),
  onUp: ({ touch }) => touch.setButton(false)
};
