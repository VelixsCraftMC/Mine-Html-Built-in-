// Prinsip: yang tidak terlihat kamera tidak digambar. Dua lapis pembuangan untuk mesh chunk:
//   1. Frustum culling: chunk yang kotak pembatasnya di luar kerucut pandang dilewati utuh.
//   2. Face culling per arah: mesh chunk dikelompokkan per arah sisi (atas, bawah, +X, -X, +Z, -Z). Sisi yang
//      menghadap menjauhi kamera (mis. sisi bawah tanah saat kamera di atasnya) tidak dikirim ke GPU sama sekali.

// Indeks arah sama dengan FACES di chunk-mesher: 0 atas, 1 bawah, 2 +X, 3 -X, 4 +Z, 5 -Z
export const FACE_AXIS = [1, 1, 0, 0, 2, 2]; // sumbu normal (0 x, 1 y, 2 z)
export const FACE_POS = [true, false, true, false, true, false]; // normal ke arah +sumbu?

const EPS = 0.001; // condong menggambar bila ragu (hindari sisi berkedip di batas)
const planes = new Float32Array(24); // 6 bidang kerucut: (a, b, c, d) ternormalisasi

// Ambil 6 bidang kerucut pandang dari matriks view-proyeksi (kolom-utama). Panggil sekali per frame.
export function updateFrustum(m) {
  for (let i = 0; i < 6; i++) {
    const axis = i >> 1, sign = i & 1 ? -1 : 1; // kiri/kanan, bawah/atas, dekat/jauh
    let a = m[3] + sign * m[axis], b = m[7] + sign * m[4 + axis];
    let c = m[11] + sign * m[8 + axis], d = m[15] + sign * m[12 + axis];
    const len = Math.hypot(a, b, c) || 1;
    planes[i * 4] = a / len; planes[i * 4 + 1] = b / len; planes[i * 4 + 2] = c / len; planes[i * 4 + 3] = d / len;
  }
}

// Kotak [x0, y0, z0, x1, y1, z1] sebagian/seluruhnya di dalam kerucut pandang?
export function boxVisible(b) {
  for (let i = 0; i < 24; i += 4) {
    const a = planes[i], bb = planes[i + 1], c = planes[i + 2], d = planes[i + 3];
    // titik kotak terjauh searah normal bidang; bila itu pun di belakang bidang, kotak di luar
    const px = a >= 0 ? b[3] : b[0], py = bb >= 0 ? b[4] : b[1], pz = c >= 0 ? b[5] : b[2];
    if (a * px + bb * py + c * pz + d < 0) return false;
  }
  return true;
}

// Bola (pusat x, y, z; jari-jari r) sebagian/seluruhnya di dalam kerucut pandang? (memakai bidang frame ini dari updateFrustum)
export function sphereVisible(x, y, z, r) {
  for (let i = 0; i < 24; i += 4) {
    if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -r) return false;
  }
  return true;
}

// Sisi arah f (bidang di koordinat plane) menghadap kamera di cam?
function faceVisible(f, plane, cam) {
  const v = cam[FACE_AXIS[f]];
  return FACE_POS[f] ? v >= plane - EPS : v <= plane + EPS;
}

// Gambar hanya kelompok sisi yang menghadap kamera; kelompok bersebelahan digabung jadi satu draw call.
// mesh: hasil ChunkGpu.upload = { vao, ranges (awal, jumlah quad per arah), planes (koordinat bidang per arah) }.
// Quad k memakai index 6k..6k+5 dari index buffer bersama (uint32, 4 byte), jadi awal = quad * 24 byte.
export function drawFacing(gl, mesh, cam) {
  const r = mesh.ranges, p = mesh.planes;
  gl.bindVertexArray(mesh.vao);
  let start = 0, count = 0;
  for (let f = 0; f < 6; f++) {
    const n = r[f * 2 + 1];
    if (n === 0) continue;
    if (!faceVisible(f, p[f], cam)) { // grup ini dilewati: tutup rentang yang sedang berjalan
      if (count) gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_INT, start * 24);
      count = 0;
      continue;
    }
    if (count && start + count === r[f * 2]) count += n;
    else {
      if (count) gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_INT, start * 24);
      start = r[f * 2]; count = n;
    }
  }
  if (count) gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_INT, start * 24);
}
