import { WorldConfig as W } from "./config.js";

const AREA = W.chunk * W.chunk;

// Generator dunia flat: y -4 = bedrock, y -3..-2 = dirt, y -1 = grass block, selebihnya udara. Murni dan deterministik, jadi
// chunk yang belum digenerasi bisa dibaca "virtual" lewat idAt(y) tanpa menyimpan apa pun.
// Ganti generator = berikan objek lain dengan idAt(y), topY, dan fill(chunk) ke BlockGrid.
export class FlatGenerator {
  constructor(dirtId, grassId, bedrockId) {
    this.dirt = dirtId;
    this.grass = grassId || dirtId;
    this.bedrock = bedrockId || dirtId; // tanpa bedrock (aset hilang) = dirt
    this.topY = -1; // y blok padat tertinggi di setiap kolom
  }

  idAt(y) {
    if (y >= 0 || y < W.minY) return 0;
    return y === -1 ? this.grass : y === W.minY ? this.bedrock : this.dirt;
  }

  // Mengisi data chunk (Uint8Array AREA x sizeY) dan heightmap top (Int16Array AREA)
  fill(chunk) {
    const solid = -W.minY; // jumlah lapisan padat (4)
    chunk.data.fill(this.bedrock, 0, AREA);                    // lapisan paling bawah (y = minY)
    chunk.data.fill(this.dirt, AREA, (solid - 1) * AREA);
    chunk.data.fill(this.grass, (solid - 1) * AREA, solid * AREA);
    chunk.top.fill(this.topY);
  }
}
