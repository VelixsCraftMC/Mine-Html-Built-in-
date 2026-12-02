import { BlockTypes } from "../blocks/block-types.js";
import { DX, DZ, LEFT, RIGHT } from "./door-config.js";

// Sisi engsel pintu baru, sama dengan DoorBlock.getHinge Minecraft Java:
// engsel menempel ke dinding penuh di sampingnya, bergabung dengan pintu tetangga (pintu ganda), selain itu ikut sisi tempat blok diklik.
// look = arah pandang pemain (0..3); (hx, hz) = titik klik di dunia; (x, y, z) = sel bawah pintu.
export function hingeFor(store, x, y, z, look, hx, hz) {
  const g = store.grid, l = (look + 3) & 3, r = (look + 1) & 3;   // l = kiri pemain, r = kanan pemain
  const lx = x + DX[l], lz = z + DZ[l], rx = x + DX[r], rz = z + DZ[r];
  const full = (bx, by, bz) => { const id = g.get(bx, by, bz); return id !== 0 && BlockTypes.opaque[id] === 1; };
  const lowerDoor = (bx, bz) => { const c = store.at(bx, y, bz); return !!c && !c.upper; };
  const i = (full(lx, y, lz) ? -1 : 0) + (full(lx, y + 1, lz) ? -1 : 0) + (full(rx, y, rz) ? 1 : 0) + (full(rx, y + 1, rz) ? 1 : 0);
  const leftDoor = lowerDoor(lx, lz), rightDoor = lowerDoor(rx, rz);
  if ((!leftDoor || rightDoor) && i <= 0) {
    if ((!rightDoor || leftDoor) && i >= 0) {
      const j = DX[look], k = DZ[look], d0 = hx - x, d1 = hz - z;
      return (j >= 0 || !(d1 < 0.5)) && (j <= 0 || !(d1 > 0.5)) && (k >= 0 || !(d0 > 0.5)) && (k <= 0 || !(d0 < 0.5)) ? LEFT : RIGHT;
    }
    return LEFT;
  }
  return RIGHT;
}
