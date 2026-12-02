// Konstanta chest. Arah 0..3 = utara (-z), timur (+x), selatan (+z), barat (-x); putar searah jarum jam = +1 (dilihat dari atas).
// Model chest (assets/models/entity/chest/*.json) menghadap utara: gembok di sisi z = 0.
export const SLOTS = 27;                 // isi satu chest (tiga baris); double chest = dua chest = 54 slot
export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];

// Jenis chest (ChestType Minecraft). LEFT tersambung ke arah searah jarum jam dari hadapnya, RIGHT ke arah sebaliknya.
export const SINGLE = 0, LEFT = 1, RIGHT = 2;

export const cw = d => (d + 1) & 3;
export const ccw = d => (d + 3) & 3;
export const opposite = t => (t === LEFT ? RIGHT : LEFT);

// Indeks arah dari vektor satuan sumbu (dx, dz)
export function dirIndex(dx, dz) {
  return dz < 0 ? 0 : dx > 0 ? 1 : dz > 0 ? 2 : 3;
}

// Memutar titik (a, b) = (x, z) relatif pusat sebesar k x 90 derajat searah jarum jam (dilihat dari atas, +z ke bawah)
export const rotX = (k, a, b) => (k === 0 ? a : k === 1 ? -b : k === 2 ? -a : b);
export const rotZ = (k, a, b) => (k === 0 ? b : k === 1 ? a : k === 2 ? -b : -a);

export const LID_PER_MS = 0.1 / 50;      // tutup membuka 0,1 per tick (20 tick/detik) = 0,5 detik penuh
export const LID_MAX_ANGLE = Math.PI / 2;
