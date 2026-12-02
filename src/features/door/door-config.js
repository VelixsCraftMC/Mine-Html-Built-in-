// Konstanta door (Minecraft Java: block state facing / half / hinge / open).
// Arah 0..3 = utara (-z), timur (+x), selatan (+z), barat (-x), sama dengan chest. facing = arah pandang pemain saat memasang:
// daun pintu tertutup berada di sisi DEKAT pemain (berlawanan dengan facing). Hinge dihitung dari sudut pandang pemain itu.
export { DX, DZ, cw, ccw, rotX, rotZ } from "../chest/chest-config.js";

export const LEFT = 0, RIGHT = 1;   // DoorHingeSide
export const THICK = 3;             // tebal daun pintu (px model, 3/16 blok)

// Nama tulang di door.geo.json. Geometri bawaan = engsel kanan (daun menghadap utara di sisi selatan sel, engsel di timur); "_flipped" = engsel kiri.
export const bone = (open, hinge) => `door_${open ? "open" : "closed"}${hinge === LEFT ? "_flipped" : ""}`;
