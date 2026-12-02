const HALF = 0.3;      // setengah lebar pemain
const HEIGHT = 1.8;
const STEP = 0.25;
const EDGE_DROP = 0.6;  // jongkok: tidak mau melangkah ke tempat yang lantainya lebih dari ini di bawah kaki (stepHeight Java)
const EDGE_STEP = 0.05; // penyusutan gerak per percobaan saat menahan di tepi (sama dengan Java)     // maks gerak per sub-langkah (mencegah menembus blok saat jatuh cepat)
const EPS = 1e-4;
const TINY = 1e-7;
const EXT_LO = [HALF, 0, HALF];       // jarak dari posisi pemain ke tepi bawah/belakang kotaknya, per sumbu
const EXT_HI = [HALF, HEIGHT, HALF];  // ... ke tepi atas/depan

// Tabrakan pemain (kotak 0,6 x 1,8) dengan grid blok. Dipakai PlayerPhysics lewat world.setCollider.
// move() menggeser pos menurut vel dan menghentikan kecepatan di sumbu yang tertahan.
// partial(id, x, y, z, box) (opsional): true = blok ini lebih kecil dari satu sel (mis. chest) dan box [x0,y0,z0,x1,y1,z1] diisi
// kotak mutlaknya; false/tidak ada = sel penuh.
export class BlockCollision {
  // bouncy (opsional): Uint8Array indeks id; bouncy[id] = 1 berarti mendarat di blok itu memantulkan pemain (bed)
  constructor(grid, partial = null, bouncy = null) {
    this.grid = grid;
    this.partial = partial;
    this.bouncy = bouncy;
    this.landBouncy = false; // true bila lantai yang ditumbuk frame ini blok pemantul
    this.impact = 0;         // kecepatan turun (blok/detik, positif) saat menumbuk lantai frame ini
    this.box = [0, 0, 0, 0, 0, 0];
    this.px = this.py = this.pz = 0;   // posisi pemain yang sedang diuji (dibaca probe)
    this.probe = b => (this.hits(b) ? 0 : -1);   // untuk blok berkotak banyak (tangga): pilih kotak yang menumpuk pemain
    this.hitDown = false; // true bila frame ini menumbuk lantai
    this.hitUp = false;   // true bila frame ini menumbuk langit-langit (kepala terbentur blok)
  }

  // Kotak blok padat di sel (bx,by,bz) yang menumpuk dengan kotak pemain di (x,y,z), atau null. Sel penuh = kotak sel.
  solidBox(bx, by, bz, x, y, z) {
    const id = this.grid.get(bx, by, bz), b = this.box;
    if (id === 0) return null;
    this.px = x; this.py = y; this.pz = z;
    if (!this.partial || !this.partial(id, bx, by, bz, b, this.probe)) { b[0] = bx; b[1] = by; b[2] = bz; b[3] = bx + 1; b[4] = by + 1; b[5] = bz + 1; return b; }
    return this.hits(b) ? b : null;
  }

  // Kotak b menumpuk kotak pemain di (px, py, pz)?
  hits(b) {
    const x = this.px, y = this.py, z = this.pz;
    return x - HALF < b[3] - TINY && x + HALF > b[0] + TINY && y < b[4] - TINY && y + HEIGHT > b[1] + TINY &&
      z - HALF < b[5] - TINY && z + HALF > b[2] + TINY;
  }

  overlaps(x, y, z) {
    const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF - TINY);
    const y0 = Math.floor(y), y1 = Math.floor(y + HEIGHT - TINY);
    const z0 = Math.floor(z - HALF), z1 = Math.floor(z + HALF - TINY);
    for (let by = y0; by <= y1; by++)
      for (let bz = z0; bz <= z1; bz++)
        for (let bx = x0; bx <= x1; bx++)
          if (this.solidBox(bx, by, bz, x, y, z)) return true;
    return false;
  }

  // Berpijak di atas blok (probe 1 mm di bawah kaki)
  supported(p) {
    return this.overlaps(p[0], p[1] - 1e-3, p[2]);
  }

  // safe = jongkok di atas tanah: gerak horizontal dipotong supaya tidak melewati tepi blok (tidak jatuh), seperti Java
  move(p, v, dt, safe = false) {
    this.hitDown = false;
    this.hitUp = false;
    this.landBouncy = false;
    this.impact = 0;
    if (this.overlaps(p[0], p[1], p[2])) this.pushOut(p);
    this.axis(p, v, dt, 1);
    if (!safe || !this.supported(p)) {
      this.axis(p, v, dt, 0);
      this.axis(p, v, dt, 2);
      return;
    }
    const mv = this.tmp || (this.tmp = [0, 0, 0]);
    let dx = v[0] * dt, dz = v[2] * dt;
    const y = p[1] - EDGE_DROP, shrink = d => (d > -EDGE_STEP && d < EDGE_STEP ? 0 : d > 0 ? d - EDGE_STEP : d + EDGE_STEP);
    while (dx !== 0 && !this.overlaps(p[0] + dx, y, p[2])) dx = shrink(dx);
    while (dz !== 0 && !this.overlaps(p[0], y, p[2] + dz)) dz = shrink(dz);
    while (dx !== 0 && dz !== 0 && !this.overlaps(p[0] + dx, y, p[2] + dz)) { dx = shrink(dx); dz = shrink(dz); }
    mv[0] = dx / dt; mv[1] = 0; mv[2] = dz / dt;
    this.axis(p, mv, dt, 0);
    this.axis(p, mv, dt, 2);
    if (mv[0] === 0 && dx !== 0) v[0] = 0;   // menumbuk dinding: kecepatan berhenti; ditahan di tepi: kecepatan dibiarkan seperti Java
    if (mv[2] === 0 && dz !== 0) v[2] = 0;
  }

  // Pemain sudah menumpuk blok (mis. pintu menutup/terbuka di atasnya): geser horizontal ke sisi bebas terdekat (seperti Java),
  // bukan didorong ke atas melewati blok. Tidak ada sisi bebas = dibiarkan (resolve biasa).
  pushOut(p) {
    const x0 = Math.floor(p[0] - HALF), x1 = Math.floor(p[0] + HALF - TINY), y0 = Math.floor(p[1]), y1 = Math.floor(p[1] + HEIGHT - TINY);
    const z0 = Math.floor(p[2] - HALF), z1 = Math.floor(p[2] + HALF - TINY), boxes = [];
    for (let by = y0; by <= y1; by++)
      for (let bz = z0; bz <= z1; bz++)
        for (let bx = x0; bx <= x1; bx++) { const b = this.solidBox(bx, by, bz, p[0], p[1], p[2]); if (b) boxes.push(b.slice()); }
    const need = [0, 0, 0, 0];   // geseran yang dibutuhkan ke +x, -x, +z, -z agar lepas dari semua kotak
    for (const b of boxes) {
      need[0] = Math.max(need[0], b[3] - (p[0] - HALF)); need[1] = Math.max(need[1], p[0] + HALF - b[0]);
      need[2] = Math.max(need[2], b[5] - (p[2] - HALF)); need[3] = Math.max(need[3], p[2] + HALF - b[2]);
    }
    const order = [0, 1, 2, 3].sort((a, b) => need[a] - need[b]);
    for (const d of order) {
      const s = need[d] + EPS, nx = p[0] + (d === 0 ? s : d === 1 ? -s : 0), nz = p[2] + (d === 2 ? s : d === 3 ? -s : 0);
      if (!this.overlaps(nx, p[1], nz)) { p[0] = nx; p[2] = nz; return; }
    }
  }

  axis(p, v, dt, a) {
    const d = v[a] * dt;
    if (d === 0) return;
    const n = Math.ceil(Math.abs(d) / STEP);
    const step = d / n;
    for (let i = 0; i < n; i++) {
      p[a] += step;
      if (!this.overlaps(p[0], p[1], p[2])) continue;
      const vy = v[a];
      this.resolve(p, a, step);
      if (a === 1 && this.hitDown && step < 0) this.impact = -vy;   // kecepatan benturan sebelum dinolkan (dipakai pantulan bed)
      v[a] = 0;
      return;
    }
  }

  // Dorong pos ke permukaan terdekat dari semua kotak yang ditumbuk pada sumbu a (sel penuh maupun kotak kecil seperti chest)
  resolve(p, a, step) {
    const x0 = Math.floor(p[0] - HALF), x1 = Math.floor(p[0] + HALF - TINY);
    const y0 = Math.floor(p[1]), y1 = Math.floor(p[1] + HEIGHT - TINY);
    const z0 = Math.floor(p[2] - HALF), z1 = Math.floor(p[2] + HALF - TINY);
    let limit = step > 0 ? Infinity : -Infinity, landId = 0;
    for (let by = y0; by <= y1; by++)
      for (let bz = z0; bz <= z1; bz++)
        for (let bx = x0; bx <= x1; bx++) {
          const b = this.solidBox(bx, by, bz, p[0], p[1], p[2]);
          if (!b) continue;
          if (step > 0) limit = Math.min(limit, b[a] - EXT_HI[a]);       // tepi depan pemain berhenti di sisi dekat kotak
          else {
            const top = b[a + 3] + EXT_LO[a];                            // tepi belakang pemain berhenti di sisi jauh kotak
            if (top > limit) { limit = top; landId = this.grid.get(bx, by, bz); }
          }
        }
    if (limit === Infinity || limit === -Infinity) return;
    if (a === 1) {
      if (step < 0) { p[1] = limit; this.hitDown = true; this.landBouncy = !!(this.bouncy && this.bouncy[landId]); }
      else { p[1] = limit - EPS; this.hitUp = true; }
    } else {
      p[a] = step > 0 ? limit - EPS : limit + EPS;
    }
  }
}
