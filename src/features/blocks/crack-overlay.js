import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { MeshVao } from "../../shaders/RenderVulkan/mesh-vao.js";
import { ShaderPack } from "../../shaders/shader-pack.js";
import { SurvivalConfig as S } from "../survival/config.js";

const PAD = 0.002;   // sedikit di luar blok agar tidak z-fighting
const URL = n => `assets/textures/environment/destroy_stage_${n}.png`;

// Satu sisi kotak: titik sudut (a,b,c,d) + uv (u,v) per titik; uv memakai koordinat dalam sel (0..1), jadi blok penuh
// memakai seluruh tekstur retakan dan chest (kotak lebih kecil) memakai bagian yang sama dengan sisi blok di sel.
function faces(b) {
  const [x0, y0, z0, x1, y1, z1] = b;
  const q = (p, uv) => ({ p, uv });
  return [
    [q([x0, y0, z1], [x0, 1 - y0]), q([x1, y0, z1], [x1, 1 - y0]), q([x1, y1, z1], [x1, 1 - y1]), q([x0, y1, z1], [x0, 1 - y1])], // selatan (+z)
    [q([x1, y0, z0], [x1, 1 - y0]), q([x0, y0, z0], [x0, 1 - y0]), q([x0, y1, z0], [x0, 1 - y1]), q([x1, y1, z0], [x1, 1 - y1])], // utara (-z)
    [q([x1, y0, z1], [z1, 1 - y0]), q([x1, y0, z0], [z0, 1 - y0]), q([x1, y1, z0], [z0, 1 - y1]), q([x1, y1, z1], [z1, 1 - y1])], // timur (+x)
    [q([x0, y0, z0], [z0, 1 - y0]), q([x0, y0, z1], [z1, 1 - y0]), q([x0, y1, z1], [z1, 1 - y1]), q([x0, y1, z0], [z0, 1 - y1])], // barat (-x)
    [q([x0, y1, z1], [x0, z1]), q([x1, y1, z1], [x1, z1]), q([x1, y1, z0], [x1, z0]), q([x0, y1, z0], [x0, z0])],                   // atas
    [q([x0, y0, z0], [x0, z0]), q([x1, y0, z0], [x1, z0]), q([x1, y0, z1], [x1, z1]), q([x0, y0, z1], [x0, z1])]                    // bawah
  ];
}

// Mesh retakan untuk kotak b = [x0,y0,z0,x1,y1,z1] relatif sel (enam sisi, dua segitiga per sisi)
function boxMesh(b) {
  const pos = [], uvs = [];
  const grown = [b[0] - PAD, b[1] - PAD, b[2] - PAD, b[3] + PAD, b[4] + PAD, b[5] + PAD];
  const side = faces(b), big = faces(grown);
  for (let f = 0; f < 6; f++) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(big[f][i].p[0], big[f][i].p[1], big[f][i].p[2]);
      uvs.push(side[f][i].uv[0], side[f][i].uv[1]);
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uvs), normals: new Float32Array(pos.length) };
}

// Retakan pada blok yang sedang dihancurkan di Survival: destroy_stage_0..9 dipilih dari progres (BlockBreak.stage).
export class CrackOverlay {
  constructor(gl) {
    this.gl = gl;
    this.program = ShaderPack.create(gl, "crack");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), offset: loc("u_offset"), tex: loc("u_texture") };
    this.textures = [];
    for (let i = 0; i < S.breaking.stages; i++) this.textures.push(TextureLoader.load(gl, URL(i), null, [0, 0, 0, 0])); // belum dimuat = transparan (tak tergambar)
    this.mesh = MeshVao.create(gl, boxMesh([0, 0, 0, 1, 1, 1]));
    this.boxes = new Map();   // kotak khusus (chest) -> mesh
  }

  meshFor(box) {
    if (!box) return this.mesh;
    const k = box.map(v => Math.round(v * 1000)).join(",");
    let m = this.boxes.get(k);
    if (!m) { m = MeshVao.create(this.gl, boxMesh(Array.from(box))); this.boxes.set(k, m); }
    return m;
  }

  // box (opsional) = kotak relatif sel untuk blok yang lebih kecil dari satu sel
  render(camera, x, y, z, stage, box = null) {
    const tex = this.textures[stage];
    if (!tex) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.uniform3f(this.u.offset, x, y, z);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.u.tex, 0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.DST_COLOR, gl.SRC_COLOR, gl.ZERO, gl.ONE);   // 2 * tekstur * latar; alfa kanvas tidak disentuh
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-1, -1);
    MeshVao.draw(gl, this.meshFor(box));
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  dispose() {
    const gl = this.gl;
    MeshVao.dispose(gl, this.mesh);
    this.boxes.forEach(m => MeshVao.dispose(gl, m));
    this.boxes.clear();
    this.textures.forEach(t => TextureLoader.dispose(gl, t));
    ShaderProgram.dispose(gl, this.program);
    this.textures = []; this.mesh = this.program = this.gl = null;
  }
}
