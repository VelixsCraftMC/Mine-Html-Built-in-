import { WorldConfig as W } from "./config.js";
import { BlockLight } from "./block-light.js";

const FLOATS = 9;            // posisi 3 + uv 2 + normal 3 + shade 1
const PER_PARTICLE = 6 * FLOATS;
const GRAVITY = 16;          // blok/detik^2 (sama dengan Minecraft)
const BURST_SOFT = 256;      // pecahan hidup di atas ini: ledakan blok dikurangi setengah
const BURST_HARD = 512;      // ...dan di atas ini: seperempat
const DRAG = 0.98;           // per 50 ms
const CORNERS = [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]]; // sx, sy, ku, kv
const ORDER = [0, 1, 2, 0, 2, 3];
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.866;   // ~ distribusi normal (sigma 1)

// Pecahan kecil saat blok hancur (seperti Minecraft: 4x4x4 potong, tiap potong memakai 4x4 piksel acak
// dari tekstur sisi blok). Quad menghadap kamera, satu VBO dinamis, tanpa alokasi per frame.
export class BlockParticles {
  constructor(gl, res, grid, light) {
    this.gl = gl;
    this.res = res;
    this.grid = grid;
    this.light = light;
    this.hit = [0, 0];   // permukaan atas bentuk yang ditumbuk (grid.pointSolid)
    const max = this.max = W.maxParticles;
    this.p = Array.from({ length: max }, () => ({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, u: 0, v: 0, du: 0, dv: 0, cell: NaN, sh: 1 }));
    this.act = new Int32Array(max);   // indeks pecahan yang hidup: update/render hanya menyentuh ini, bukan seluruh kolam 1024
    this.nAct = 0;
    this.next = 0;
    this.count = 0;
    this.density = 1;   // Video Settings > Particles: 1 = semua, 0,5 = Decreased, 0,25 = Minimal
    this.maxDist2 = Infinity;   // Video Settings > Particle Distance: pecahan lebih jauh dari ini (blok kuadrat) dari kamera tidak digambar
    this.data = new Float32Array(max * PER_PARTICLE);
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  // Ambil satu slot pecahan (yang tertua ditimpa bila kolam penuh) dan daftarkan ke daftar aktif bila sebelumnya mati
  take() {
    const i = this.next, q = this.p[i];
    this.next = i + 1 === this.max ? 0 : i + 1;
    if (!q.alive) this.act[this.nAct++] = i;
    q.alive = true;
    q.cell = NaN;   // cahaya dihitung ulang untuk posisi baru
    return q;
  }

  // Meledak dari blok (bx, by, bz) dengan tile numId. Makin banyak pecahan hidup, makin sedikit yang ditambah:
  // menghancurkan banyak blok beruntun tidak menumpuk ratusan pecahan (biaya per frame tetap terbatas).
  burst(bx, by, bz, numId) {
    const tile = this.res.tiles[numId];
    if (!tile) return;
    const r = tile.particle || tile.side; // grass block: tekstur dirt, tanpa warna (seperti Java)
    const tu = (r[2] - r[0]) / 4, tv = (r[3] - r[1]) / 4;
    const load = this.nAct, cnt = load < BURST_SOFT ? W.particleCount : load < BURST_HARD ? W.particleCount >> 1 : W.particleCount >> 2;
    const n = this.density < 1 ? Math.max(1, Math.round(cnt * this.density)) : cnt;
    for (let i = 0; i < n; i++) {
      const q = this.take();
      const ox = Math.random(), oy = Math.random(), oz = Math.random();
      q.x = bx + ox; q.y = by + oy; q.z = bz + oz;
      q.vx = (ox - 0.5) * 3 + (Math.random() - 0.5) * 1.5;
      q.vy = (oy - 0.5) * 3 + Math.random() * 1.5;
      q.vz = (oz - 0.5) * 3 + (Math.random() - 0.5) * 1.5;
      q.life = 0.4 + Math.random() * 0.8;
      q.size = 0.05 + Math.random() * 0.04;
      q.u = r[0] + Math.floor(Math.random() * 4) * tu; q.du = tu;
      q.v = r[1] + Math.floor(Math.random() * 4) * tv; q.dv = tv;
    }
  }

  // Satu pecahan gaya Particle Java (dipakai lari dan mendarat): arah dasar (dx, dy, dz) dalam blok/tick + acak +-0,4,
  // dinormalkan lalu dikali (rand + rand + 1) x 0,15 x 0,4 blok/tick. Tekstur = potongan acak dari tile blok (seperti burst).
  kick(x, y, z, numId, dx, dy, dz) {
    if (this.density < 1 && Math.random() > this.density) return;
    const tile = this.res.tiles[numId];
    if (!tile) return;
    const r = tile.particle || tile.side;
    const tu = (r[2] - r[0]) / 4, tv = (r[3] - r[1]) / 4;
    const q = this.take();
    const ax = dx + (Math.random() * 2 - 1) * 0.4, ay = dy + (Math.random() * 2 - 1) * 0.4, az = dz + (Math.random() * 2 - 1) * 0.4;
    const k = (Math.random() + Math.random() + 1) * 0.15 * 0.4 * 20 / (Math.hypot(ax, ay, az) || 1);   // x 20: blok/tick -> blok/detik
    q.x = x; q.y = y; q.z = z;
    q.vx = ax * k; q.vy = ay * k; q.vz = az * k;
    q.life = Math.min(1.6, 0.2 / (Math.random() * 0.9 + 0.1));   // 4 / (rand x 0,9 + 0,1) tick
    q.size = 0.05 + Math.random() * 0.04;
    q.u = r[0] + Math.floor(Math.random() * 4) * tu; q.du = tu;
    q.v = r[1] + Math.floor(Math.random() * 4) * tv; q.dv = tv;
  }

  // Lari: 1 pecahan per tick game di bawah kaki, terlempar ke belakang arah lari dan ke atas. (vx, vz) = kecepatan pemain (blok/detik).
  sprint(px, py, pz, vx, vz, numId) {
    this.kick(px + (Math.random() - 0.5) * 0.6, py + 0.1, pz + (Math.random() - 0.5) * 0.6, numId, -vx / 20 * 4, 1.5, -vz / 20 * 4);
  }

  // Mendarat dari jatuh > 3 blok: jumlah = 150 x min(0,2 + luka / 15, 2,5) dari titik kaki, menyebar ke segala arah (luka = ceil(jarak - 3))
  land(px, py, pz, numId, fall) {
    const n = Math.min(this.max >> 1, Math.floor(150 * Math.min(0.2 + Math.ceil(fall - 3) / 15, 2.5)));
    for (let i = 0; i < n; i++) this.kick(px, py + 0.01, pz, numId, gauss() * 0.15, gauss() * 0.15, gauss() * 0.15);
  }

  update(dtMs) {
    const dt = dtMs / 1000, g = this.grid, drag = Math.pow(DRAG, dtMs / 50), act = this.act, P = this.p;
    for (let j = 0; j < this.nAct; j++) {
      const q = P[act[j]];
      q.life -= dt;
      if (q.life <= 0) { q.alive = false; act[j] = act[--this.nAct]; j--; continue; }   // mati: cabut dari daftar aktif (tukar dengan yang terakhir)
      q.vy -= GRAVITY * dt;
      const nx = q.x + q.vx * dt, ny = q.y + q.vy * dt, nz = q.z + q.vz * dt;
      const h = this.hit;
      if (g.pointSolid(nx, q.y, q.z)) q.vx *= -0.3; else q.x = nx;
      if (g.pointSolid(q.x, q.y, nz)) q.vz *= -0.3; else q.z = nz;
      if (g.pointSolid(q.x, ny, q.z, h)) {
        if (q.vy < 0) { q.y = h[0]; q.vx *= 0.6; q.vz *= 0.6; }
        q.vy = 0;
      } else q.y = ny;
      q.vx *= drag; q.vz *= drag;
    }
  }

  render(camera) {
    const n = this.nAct;
    this.count = 0;
    if (n === 0) return;
    const cam = camera.position, r2 = this.maxDist2, m = camera.viewMatrix, d = this.data, act = this.act, P = this.p, light = this.light;
    const rx = m[0], ry = m[4], rz = m[8]; // sumbu kanan kamera di dunia
    const ux = m[1], uy = m[5], uz = m[9]; // sumbu atas kamera di dunia
    let o = 0, drawn = 0;
    for (let j = 0; j < n; j++) {
      const q = P[act[j]], s = q.size;
      if (r2 !== Infinity) { const dx = q.x - cam[0], dy = q.y - cam[1], dz = q.z - cam[2]; if (dx * dx + dy * dy + dz * dz > r2) continue; }
      drawn++;
      // Pecahan memakai cahaya sel tempatnya berada (seperti partikel Minecraft); dicari ulang hanya bila pindah sel
      const cx = Math.floor(q.x), cy = Math.floor(q.y), cz = Math.floor(q.z), cell = (cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791);
      if (cell !== q.cell) { q.cell = cell; q.sh = BlockLight.brightness(light.level(cx, cy, cz)); }
      const sh = q.sh;
      for (let k = 0; k < 6; k++) {
        const e = CORNERS[ORDER[k]];
        d[o++] = q.x + (rx * e[0] + ux * e[1]) * s;
        d[o++] = q.y + (ry * e[0] + uy * e[1]) * s;
        d[o++] = q.z + (rz * e[0] + uz * e[1]) * s;
        d[o++] = q.u + e[2] * q.du; d[o++] = q.v + e[3] * q.dv;
        d[o++] = 0; d[o++] = 1; d[o++] = 0; // normal atas = paling terang
        d[o++] = sh;
      }
    }
    this.count = drawn;
    if (drawn === 0) return;
    const gl = this.gl;
    this.res.use(camera);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, drawn * PER_PARTICLE);
    gl.drawArrays(gl.TRIANGLES, 0, drawn * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    this.vbo = this.vao = this.gl = this.p = this.act = this.data = this.light = null;
  }
}
