// Pemilik VAO + VBO-nya, sehingga dispose tidak menyisakan buffer GPU (leak).
// Posisi, uv, normal (dan shade bila ada) disisipkan ke SATU VBO: satu unggahan dan satu aliran memori per simpul
// (sebelumnya 3-4 buffer terpisah), lebih ramah cache GPU seluler.
export class MeshVao {
  static create(gl, mesh) {
    if (!mesh) return null;
    const n = mesh.positions.length / 3, shades = mesh.shades || null;
    const floats = shades ? 9 : 8, stride = floats * 4;
    const data = new Float32Array(n * floats);
    const P = mesh.positions, U = mesh.uvs, N = mesh.normals;
    for (let i = 0, o = 0; i < n; i++, o += floats) {
      data[o] = P[i * 3]; data[o + 1] = P[i * 3 + 1]; data[o + 2] = P[i * 3 + 2];
      data[o + 3] = U[i * 2]; data[o + 4] = U[i * 2 + 1];
      data[o + 5] = N[i * 3]; data[o + 6] = N[i * 3 + 1]; data[o + 7] = N[i * 3 + 2];
      if (shades) data[o + 8] = shades[i];   // opsional: cahaya + AO per titik sudut (blok)
    }
    const vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 20);
    if (shades) { gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32); }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { vao, buffers: [vbo], count: n };
  }

  static draw(gl, mesh) {
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  static dispose(gl, mesh) {
    if (!gl || !mesh) return;
    mesh.buffers.forEach(b => gl.deleteBuffer(b));
    gl.deleteVertexArray(mesh.vao);
    mesh.buffers = [];
    mesh.vao = null;
  }
}
