// Joystick analog (joystick_frame.png 64 px + joystick_knob.png 32 px). Ukuran 64/22 unit = tepat 64 piksel-tekstur.
//   analog      : joystick muncul di jari pada area kiri-bawah layar, hilang saat jari diangkat
//   analogFixed : joystick tetap di kiri-bawah (tengahnya sejajar tengah d-pad)
const base = { type: "analog", anchor: "bottom-left", size: 64 / 22, offset: [0.795, -0.795] };
export default [
  { ...base, id: "analog", modes: ["analog"], fixed: false },
  { ...base, id: "analogFixed", modes: ["analogFixed"], fixed: true }
];
