import { dropHeld } from "../../inventory/drop-out.js";

const HOLD_MS = 500;   // tahan selama ini = buang seluruh tumpukan (seperti Ctrl+Q); ketuk singkat = buang satu (seperti Q)
let downAt = 0;

// Buang item di slot hotbar terpilih: tepat di kanan tombol inventory. Item melesat dari depan mata searah pandangan
// dan lengan mengayun (lihat dropStack). Spectator dan pemain mati tidak bisa membuang.
export default {
  id: "drop",
  icon: "drop",
  anchor: "bottom-center",
  hb: true,
  marginPx: 0,
  offset: [1.25, 0],
  isVisible: ({ options }) => options.controls.dropButton,   // layar Controls
  onDown: () => { downAt = performance.now(); },
  onUp: ctx => dropHeld(ctx, performance.now() - downAt >= HOLD_MS)
};
