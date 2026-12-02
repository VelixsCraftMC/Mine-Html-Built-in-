// Label nama ikut miring bersama kamera (Free Cam / Free Lock): pusat label = titik di atas kepala (arah "atas" dunia, ikut berputar di layar),
// dan kotak labelnya diputar sebesar kemiringan kamera, jadi teks sejajar dengan cakrawala, bukan dengan tepi layar.

// Pusat label di ruang kamera untuk titik dunia (x, y, z); v = matriks view (kolom-utama)
export function labelCenter(out, v, x, y, z) {
  out[0] = v[0] * x + v[4] * y + v[8] * z + v[12];
  out[1] = v[1] * x + v[5] * y + v[9] * z + v[13];
  out[2] = v[2] * x + v[6] * y + v[10] * z + v[14];
  return out;
}

// Putaran kotak label di ruang kamera: [cos, sin] dari kemiringan kamera (sama dengan Rz yang dipakai matriks view)
export function labelRot(out, tilt) {
  out[0] = Math.cos(tilt || 0); out[1] = Math.sin(tilt || 0);
  return out;
}
