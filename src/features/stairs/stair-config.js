// Konstanta stairs ala Minecraft Java (StairBlock: facing / half / shape). Arah 0..3 = utara (-z), timur (+x), selatan (+z), barat (-x).
// facing = arah pandang pemain saat memasang = arah tangga NAIK (sisi tinggi ada di sisi facing), sama dengan Java.
export { DX, DZ, cw, ccw, rotX, rotZ } from "../chest/chest-config.js";

export const BOTTOM = 0, TOP = 1;   // half: tangga berdiri (anak tangga di atas lempeng bawah) atau terbalik
export const STRAIGHT = 0, INNER_LEFT = 1, INNER_RIGHT = 2, OUTER_LEFT = 3, OUTER_RIGHT = 4;   // StairsShape
export const DIR_NAME = ["north", "east", "south", "west"];
export const back = d => (d + 2) & 3;

// Berkas geo Bedrock memakai sumbu X yang dicerminkan (timur = X negatif), seperti semua geo Bedrock di proyek ini (geo-item).
export const MIRROR_X = true;

export const PLAYER_HALF = 0.3, PLAYER_HEIGHT = 1.8;   // kotak pemain (sama dengan BlockCollision)
