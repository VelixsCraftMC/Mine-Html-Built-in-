const TILE = 16;
const COLS = 16;       // atlas 256 x 256 = sampai 256 tekstur
const INSET = 0.02;    // piksel; mencegah tetesan warna tetangga di tepi tile

// Menyusun semua tekstur blok jadi satu gambar agar satu chunk = satu draw call.
export class BlockAtlas {
  // images: Map path -> gambar. Mengembalikan { canvas, rect(path) -> [u0, v0, u1, v1] }
  static build(images) {
    const paths = [...images.keys()];
    const rows = Math.max(1, Math.ceil(paths.length / COLS));
    const size = COLS * TILE;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = Math.max(TILE * rows, 1);
    const g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    const rects = new Map();
    paths.forEach((p, i) => {
      const x = (i % COLS) * TILE, y = Math.floor(i / COLS) * TILE;
      g.drawImage(images.get(p), x, y, TILE, TILE);
      const e = INSET;
      rects.set(p, [(x + e) / size, (y + e) / canvas.height, (x + TILE - e) / size, (y + TILE - e) / canvas.height]);
    });
    return { canvas, rect: p => rects.get(p) || [0, 0, 0, 0] };
  }
}
