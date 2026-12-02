import { OFFHAND } from "../inventory/inventory.js";
import { BOTTOM, TOP } from "./stair-config.js";

// Memasang tangga (StairBlock.getStateForPlacement): facing = arah pandang pemain; half = TOP bila sisi bawah blok diklik atau sisi samping
// diklik di setengah atas (fy = tinggi titik klik di dalam blok yang diklik, 0..1; ny = normal sisi yang diklik). Bentuk sudut dihitung otomatis
// dari tetangga oleh StairStore. Bila hasilnya menumpuk pemain, pemasangan dibatalkan.
export function placeStair(it, x, y, z, id, slot, fy, ny) {
  const S = it.stairs, g = it.grid, ctx = it.ctx;
  g.set(x, y, z, id);   // onChange StairStore membuat datanya; arah + half diatur setelahnya
  S.place(x, y, z, it.lookDir4(), ny < 0 || (ny === 0 && fy > 0.5) ? TOP : BOTTOM);
  if (S.hitsPlayer(x, y, z, ctx.player.pos)) { g.set(x, y, z, 0); return; }
  ctx.inventory.take(slot, 1);
  if (slot === OFFHAND) ctx.player.swingOffQueued = true;   // lengan kiri yang mengayun, bukan kanan
}
