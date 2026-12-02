const ASSET = "assets/";
const GRASS_FALLBACK = [0x91, 0xbd, 0x59]; // rumput plains, dipakai bila colormap gagal dimuat
const WHITE = [255, 255, 255];

function loadImage(url) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function newCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

// Gambar dikali warna rgb (0-255) per kanal, seperti tint Minecraft. rgb null = gambar asli.
function multiply(img, rgb) {
  if (!rgb) return img;
  const c = newCanvas(img.width, img.height);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      p[i] = Math.round(p[i] * rgb[0] / 255);
      p[i + 1] = Math.round(p[i + 1] * rgb[1] / 255);
      p[i + 2] = Math.round(p[i + 2] * rgb[2] / 255);
    }
    g.putImageData(d, 0, 0);
  } catch (err) {
    console.warn("[BlockTint] canvas tercemar (buka lewat server), tile tanpa warna:", err);
  }
  return c;
}

const clamp01 = v => Math.min(1, Math.max(0, v));

// Warna biome ala Java Edition: assets/biome/<nama>.json (temperature, downfall) + assets/colormap/<nama>.png.
class Tint {
  constructor() {
    this.biome = { id: "minecraft:plains", temperature: 0.8, downfall: 0.4 };
    this.maps = new Map();   // nama colormap -> ImageData 256 x 256
  }

  async prepare(biomeId, names) {
    try {
      const res = await fetch(`${ASSET}biome/${biomeId.replace(/^[^:]*:/, "")}.json`);
      if (res.ok) this.biome = { ...this.biome, ...(await res.json()) };
    } catch (err) {
      console.warn("[BlockTint] biome gagal dimuat, pakai plains:", err);
    }
    await Promise.all([...names].map(async n => {
      const img = await loadImage(`${ASSET}colormap/${n}.png`);
      if (!img) return;
      try {
        const g = newCanvas(img.width, img.height).getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        this.maps.set(n, g.getImageData(0, 0, img.width, img.height));
      } catch (err) {
        console.warn(`[BlockTint] colormap "${n}" tidak terbaca:`, err);
      }
    }));
  }

  // Sama dengan GrassColor.get(temperature, downfall) di Java: humidity *= temperature,
  // x = (1 - temperature) * 255, y = (1 - humidity) * 255 (dipotong ke bilangan bulat). Float 32-bit seperti Java.
  color(name, temperature, downfall) {
    const map = this.maps.get(name);
    if (!map) return name === "grass" ? GRASS_FALLBACK : WHITE;
    const t = clamp01(Math.fround(temperature)), h = clamp01(Math.fround(downfall)) * t;
    const x = Math.trunc((1 - t) * 255), y = Math.trunc((1 - h) * 255);
    const i = (y * map.width + x) * 4;
    return [map.data[i], map.data[i + 1], map.data[i + 2]];
  }

  biomeColor(name) {
    return this.color(name, this.biome.temperature, this.biome.downfall);
  }

  // Tile jadi: dasar (dikali cb) lalu overlay (dikali co) di atasnya. Warna null = tanpa tint.
  paint(base, cb, overlay, co) {
    const c = newCanvas(base.width, base.height);
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(multiply(base, cb), 0, 0);
    if (overlay) g.drawImage(multiply(overlay, co), 0, 0);
    return c;
  }
}

export const BlockTint = new Tint();
