export class ShaderProgram {
  static create(gl, vsSource, fsSource) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fsSource);

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    // Tandai flag shader untuk segera dihapus saat program dilepas
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error("Link Program Shader Gagal: " + err);
    }

    return program;
  }

  // Membuat banyak program sekaligus: semua compile + link dikirim ke driver dulu, status baru dibaca setelahnya, sehingga
  // driver (KHR_parallel_shader_compile / ANGLE) bisa mengerjakannya paralel. Mengembalikan array program (null bila gagal).
  static createMany(gl, list) {
    const jobs = list.map(([vsSource, fsSource]) => {
      try {
        const vs = gl.createShader(gl.VERTEX_SHADER), fs = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(vs, vsSource.trim()); gl.shaderSource(fs, fsSource.trim());
        gl.compileShader(vs); gl.compileShader(fs);
        const program = gl.createProgram();
        gl.attachShader(program, vs); gl.attachShader(program, fs);
        gl.linkProgram(program);
        return { program, vs, fs };
      } catch (err) { return null; }
    });
    return jobs.map(j => {
      if (!j) return null;
      const ok = gl.getProgramParameter(j.program, gl.LINK_STATUS);
      gl.deleteShader(j.vs); gl.deleteShader(j.fs);
      if (!ok) { gl.deleteProgram(j.program); return null; }
      return j.program;
    });
  }

  static compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source.trim());
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error("Kompilasi Shader Gagal: " + err);
    }
    return shader;
  }

  static dispose(gl, program) {
    if (gl && program) {
      gl.deleteProgram(program);
    }
  }
}