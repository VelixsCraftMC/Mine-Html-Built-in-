// Pilihan varian acak per posisi blok, tetap sama tiap mesh dibangun ulang (seperti Minecraft: seed dari posisi).
// Bentuk dasar dari Mth.getSeed(x, y, z), lalu diaduk supaya tiap bit berpengaruh. Hasil 32-bit tak bertanda.
export function blockHash(x, y, z) {
  let h = Math.imul(x, 3129871) ^ Math.imul(z, 116129781) ^ y;
  h = Math.imul(h, Math.imul(h, 42317861) + 11);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// Putaran sumbu Y (kelipatan 90 derajat, 0-3) untuk blok di (x, y, z) dari daftar rotasi blockstate
export function pickRotation(rots, x, y, z) {
  return rots[blockHash(x, y, z) % rots.length];
}
