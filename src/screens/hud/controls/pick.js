import { pickBlock } from "../../../features/blocks/pick-block.js";

// Pick block: ambil blok yang dibidik ke tangan. Di kiri tombol lompat.
export default {
  id: "pick",
  icon: "pick_block",   // assets/control/pick_block.png + pick_block_pressed.png
  anchor: "bottom-right",
  offset: [-4.5, -2.75],
  isVisible: ({ options }) => options.controls.pickButton,   // layar Controls
  onDown: pickBlock
};
