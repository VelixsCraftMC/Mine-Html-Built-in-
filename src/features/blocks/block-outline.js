import { ShaderProgram } from "../../shaders/RenderVulkan/shader-program.js";
import { MeshVao } from "../../shaders/RenderVulkan/mesh-vao.js";
import { ShaderPack } from "../../shaders/shader-pack.js";

const PAD = 0.002; // sedikit di luar blok agar tidak z-fighting
const ALPHA = 0.4;  // hitam, alfa 0,4 seperti Minecraft Java
const BOX = [
  [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1],
  [3, 2, 6], [3, 6, 7], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2]
];
const SIGN = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];

// Tebal garis Java: max(2,5, lebar jendela / 1920 * 2,5) piksel layar
function linePixels(gl) {
  return Math.max(2.5, gl.drawingBufferWidth / 1920 * 2.5);
}

// Balok tanpa tebal (titik sudut di ujung rusuk); a_dir (-1/+1) melebarkannya di shader sebesar setengah tebal garis dalam piksel layar
function pushBox(out, dir, x0, y0, z0, x1, y1, z1) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  for (const tri of BOX) for (const i of tri) { out.push(c[i][0], c[i][1], c[i][2]); dir.push(SIGN[i][0], SIGN[i][1], SIGN[i][2]); }
}

// Rusuk kotak b = [x0,y0,z0,x1,y1,z1] sebagai ruas [ax,ay,az,bx,by,bz] (belum diberi PAD)
function boxEdges(b) {
  const [x0, y0, z0, x1, y1, z1] = b, e = [];
  for (const y of [y0, y1]) for (const z of [z0, z1]) e.push([x0, y, z, x1, y, z]);   // sejajar X
  for (const x of [x0, x1]) for (const z of [z0, z1]) e.push([x, y0, z, x, y1, z]);   // sejajar Y
  for (const x of [x0, x1]) for (const y of [y0, y1]) e.push([x, y, z0, x, y, z1]);   // sejajar Z
  return e;
}

const EQ = 1e-6;
const lo = (a, b) => (a < b ? a : b), hi = (a, b) => (a > b ? a : b);
// Ruas s terkandung seluruhnya di ruas t (segaris, di dalam rentangnya)?
function inside(s, t) {
  for (let a = 0; a < 3; a++) {
    if (Math.abs(s[a] - t[a]) > EQ || Math.abs(s[a + 3] - t[a + 3]) > EQ) {   // sumbu bukan arah ruas: harus sama persis
      if (lo(s[a], s[a + 3]) < lo(t[a], t[a + 3]) - EQ || hi(s[a], s[a + 3]) > hi(t[a], t[a + 3]) + EQ) return false;
      if (Math.abs(t[a] - t[a + 3]) < EQ) return false;                       // t tidak membentang di sumbu ini
    }
  }
  return true;
}

// Garis seleksi untuk satu kotak atau gabungan beberapa kotak (bentuk Java: VoxelShape gabungan, mis. kasur + kaki bed).
// Rusuk yang tumpang persis di rusuk kotak lain dibuang supaya tidak digambar dua kali (akan menggelap karena dicampur dua kali).
function edgeMesh(boxes) {
  const list = [];
  boxes.forEach((b, bi) => boxEdges(b).forEach(s => list.push({ s, b, bi })));
  const out = [], dir = [];
  list.forEach((e, i) => {
    const dup = list.some((o, j) => j !== i && inside(e.s, o.s) && (!inside(o.s, e.s) || j < i));
    if (dup) return;
    const b = e.b, s = e.s;
    const p = [0, 1, 2].map(a => (Math.abs(s[a] - s[a + 3]) < EQ ? (Math.abs(s[a] - b[a]) < EQ ? b[a] - PAD : b[a + 3] + PAD) : null));
    // koordinat ruas: sumbu tetap digeser keluar kotak; sumbu arah ruas diperpanjang ke tepi kotak +- PAD
    const c0 = [], c1 = [];
    for (let a = 0; a < 3; a++) {
      if (p[a] !== null) { c0.push(p[a]); c1.push(p[a]); }
      else { c0.push(b[a] - PAD); c1.push(b[a + 3] + PAD); }
    }
    pushBox(out, dir, c0[0], c0[1], c0[2], c1[0], c1[1], c1[2]);
  });
  const n = out.length / 3;
  return { positions: new Float32Array(out), uvs: new Float32Array(n * 2), normals: new Float32Array(dir) };
}

// Kerangka hitam transparan di blok yang sedang dibidik
export class BlockOutline {
  constructor(gl) {
    this.gl = gl;
    this.program = ShaderPack.create(gl, "wire");
    const loc = n => gl.getUniformLocation(this.program, n);
    this.u = { proj: loc("u_projection"), view: loc("u_view"), offset: loc("u_offset"), color: loc("u_color"), thick: loc("u_thick") };
    this.mesh = MeshVao.create(gl, edgeMesh([[0, 0, 0, 1, 1, 1]]));
    this.boxes = new Map();   // kotak khusus (chest) -> mesh, dibuat saat pertama dibidik
  }

  // box = null (sel penuh) | satu kotak [x0..z1] | daftar kotak [[...], [...]] (bentuk gabungan, mis. bed)
  meshFor(box) {
    if (!box) return this.mesh;
    const list = typeof box[0] === "number" ? [box] : box;
    const k = list.map(b => b.map(v => Math.round(v * 1000)).join(",")).join("|");
    let m = this.boxes.get(k);
    if (!m) { m = MeshVao.create(this.gl, edgeMesh(list)); this.boxes.set(k, m); }
    return m;
  }

  // box (opsional) = kotak relatif sel untuk blok yang lebih kecil dari satu sel
  render(camera, x, y, z, box = null) {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.u.proj, false, camera.projMatrix);
    gl.uniformMatrix4fv(this.u.view, false, camera.viewMatrix);
    gl.uniform3f(this.u.offset, x, y, z);
    gl.uniform4f(this.u.color, 0, 0, 0, ALPHA);
    const focalPx = camera.projMatrix[5] * gl.drawingBufferHeight / 2;   // panjang fokus dalam piksel
    gl.uniform1f(this.u.thick, (linePixels(gl) / 2) / focalPx);
    const mesh = this.meshFor(box);
    // Dua lintasan supaya tiap piksel garis hanya dicampur SEKALI (rusuk saling tumpang di sudut dan sisi belakang balok tidak menggelapkan):
    // 1) tulis kedalaman saja, 2) gambar warna hanya di fragmen terdepan (depth EQUAL).
    gl.colorMask(false, false, false, false);
    MeshVao.draw(gl, mesh);
    gl.colorMask(true, true, true, true);
    gl.depthFunc(gl.EQUAL);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    MeshVao.draw(gl, mesh);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.bindVertexArray(null);
  }

  dispose() {
    MeshVao.dispose(this.gl, this.mesh);
    this.boxes.forEach(m => MeshVao.dispose(this.gl, m));
    this.boxes.clear();
    ShaderProgram.dispose(this.gl, this.program);
    this.mesh = this.program = this.gl = null;
  }
}
