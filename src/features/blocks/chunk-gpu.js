import { WorldConfig as W } from "./config.js";
import { VERTEX_BYTES, QUAD_BYTES } from "./mesh-scratch.js";

const MAX_QUADS = W.chunk * W.chunk * W.sizeY * 6;   // batas teoretis: 6 sisi tiap blok

// Sisi sisi GPU mesh chunk: satu VAO + satu VBO terpadat (20 byte/simpul) per chunk, index buffer bersama untuk semua chunk
// (pola 0,1,2,0,2,3 per quad). Saat chunk dibangun ulang, VAO dan VBO dipakai lagi (hanya isi buffer yang diganti),
// jadi tidak ada createBuffer/createVertexArray berulang.
//   mesh = { vao, vbo, ranges (Int32 x12: awal dan jumlah quad per arah), planes (Float32 x6), box (6), bytes }
export class ChunkGpu {
  constructor(gl) {
    this.gl = gl;
    const idx = new Uint32Array(MAX_QUADS * 6);
    for (let q = 0, i = 0; q < MAX_QUADS; q++, i += 6) {
      const v = q * 4;
      idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3;
    }
    this.ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  create() {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, VERTEX_BYTES, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, VERTEX_BYTES, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 19);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);   // terikat ke VAO ini
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { vao, vbo, ranges: new Int32Array(12), planes: new Float32Array(6), box: [0, 0, 0, 0, 0, 0] };
  }

  // Unggah hasil buildChunkMesh (data) ke mesh (null = buat baru). Mengembalikan mesh.
  upload(mesh, data) {
    const gl = this.gl;
    if (!mesh) mesh = this.create();
    const faces = data.faces, r = mesh.ranges;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.quads * QUAD_BYTES, gl.STATIC_DRAW);   // alokasi ulang = buffer lama dilepas tanpa menunggu GPU
    let quad = 0;
    for (let f = 0; f < 6; f++) {
      const n = faces[f].quads;
      r[f * 2] = quad; r[f * 2 + 1] = n;
      if (n > 0) gl.bufferSubData(gl.ARRAY_BUFFER, quad * QUAD_BYTES, faces[f].u8, 0, n * QUAD_BYTES);
      quad += n;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    mesh.planes.set(data.planes);
    for (let i = 0; i < 6; i++) mesh.box[i] = data.box[i];
    return mesh;
  }

  release(mesh) {
    if (!mesh || !this.gl) return;
    this.gl.deleteBuffer(mesh.vbo);
    this.gl.deleteVertexArray(mesh.vao);
    mesh.vbo = mesh.vao = null;
  }

  dispose() {
    if (this.gl && this.ebo) this.gl.deleteBuffer(this.ebo);
    this.ebo = this.gl = null;
  }
}
