// Semua angka dunia blok ada di sini. Dunia flat tanpa batas, dibangun per chunk (16 x 16 blok, tinggi 32).
// Kolom y -4..27: 4 lapis tanah (y -4..-1, paling atas grass block), permukaan di y = 0, 28 blok ruang bangun di atasnya.
export const WorldConfig = {   // tidak dibekukan: jarak dan fade diubah dari Video Settings lewat setViewSettings()
  minY: -4, sizeY: 32,
  chunk: 16,            // sisi chunk (blok); harus 16 (penyimpanan memakai geser bit)
  // Jarak dalam satuan chunk, diukur dari chunk pemain (persegi: 4 = kotak 9 x 9 chunk)
  renderDistance: 5,      // chunk yang digambar
  simulationDistance: 4,  // item jatuh dan entitas hanya bergerak + terlihat di sini
  fog: true,              // false = tanpa kabut jarak pada blok/item (Video Settings > Fog)
  lowPolyDistance: 3,     // chunk sejauh ini atau lebih memakai mesh LOW POLY: tanpa ambient occlusion/cahaya halus, tanpa sisi bawah, tanpa blok non-solid
  edgeMargin: 1,          // bayangan bulat dan blok non-solid (chest) dimatikan mulai simulationDistance - edgeMargin (mendekati tepi simulasi)
  chunkDistance: 4,       // chunk yang digenerasi (dimuat); chunk di luarnya dibuang bila belum diubah
  unloadMargin: 1,        // chunk dibuang setelah melewati chunkDistance + margin (mencegah kedip di tepi)
  genPerFrame: 2,         // chunk baru yang digenerasi tiap frame (terdekat dulu)
  chunkFadeMs: 700,       // lama chunk baru memudar masuk
  smoothLighting: true,   // false = cahaya datar per sisi (tanpa ambient occlusion dan rata-rata sudut); Video Settings > Smooth Lighting
  buildBudgetMs: 3,       // anggaran waktu bangun mesh per frame (ms); Infinity = semua sekaligus (Chunk Builder: Fully Blocking)
  entityScale: 1,         // pengali jarak entitas (Entity Distance 100% = 1) terhadap simulationDistance
  improvedTransparency: true,   // chunk memudar masuk dengan dua lintasan (tanpa sisi dalam tembus); false = satu lintasan, lebih murah
  biome: "minecraft:plains", // biome dunia (assets/biome/plains.json): menentukan warna rumput dari colormap
  randomTickSpeed: 3,   // sel acak per section (16 x 16 x 16) per tick game, sama dengan Minecraft Java (gamerule randomTickSpeed = 3). Bisa diubah di game: /gamerule randomTickSpeed <n>
  grassSpreadUp: 1,     // grass menjalar ke dirt di kotak 3 x 5 x 3 di sekitarnya (aturan Java: random.nextInt(5) - 3 pada sumbu Y):
  grassSpreadDown: 3,   // 1 blok ke atas dan 3 blok ke bawah, x dan z -1..+1
  tickMs: 50,           // satu tick game = 50 ms (20 tick/detik)
  maxTicksPerFrame: 5,  // batas tick susulan per frame (mencegah lonjakan setelah frame lambat)
  reach: 5,             // jangkauan menghancurkan (blok)
  breakRepeatMs: 250,   // creative: tahan = hancurkan beruntun tiap jeda ini
  voidShade: 0.9,       // kecerahan sisi bawah lapisan dasar (bedrock, menghadap void), dikali faktor sisi-bawah 0,5 di shader; 0 = hitam, 1 = seperti sisi bawah biasa
  respawnY: -30,        // jatuh sedalam ini = mati (pesan "fell out of the world"); Respawn mengembalikan ke titik awal
  maxDrops: 256,        // jumlah item jatuh maksimum di dunia (yang tertua dihapus)
  pickupDelayMs: 500,   // jeda sebelum item bisa dipungut (seperti Minecraft: 10 tick)
  itemLifespanTicks: 6000, // item hilang (despawn) saat umurnya 6000 tick game = 5 menit (Minecraft Java); umur hanya bertambah di chunk yang disimulasikan
  particleCount: 32,    // pecahan per blok yang hancur
  maxParticles: 1024     // cukup untuk 375 pecahan pendaratan Java + pecahan blok
};

// Chunk dengan jarak < DetailChunks (dari chunk pemain) masih memakai bayangan, AO, dan blok non-solid; selebihnya dihemat.
export let DetailChunks = Math.max(0, WorldConfig.simulationDistance - WorldConfig.edgeMargin);

// Chunk yang benar-benar terlihat = yang digambar DAN sudah digenerasi, jadi yang lebih kecil menentukan.
export let ViewChunks = Math.min(WorldConfig.renderDistance, WorldConfig.chunkDistance);
// Kabut penuh tepat di tepi chunk yang sudah digenerasi supaya tepi dunia tidak terlihat.
export let FogEnd = ViewChunks * WorldConfig.chunk;

// Mengubah jarak dan lama fade saat berjalan (Video Settings). Pengimpor DetailChunks/ViewChunks/FogEnd ikut berubah (live binding).
// Chunk digenerasi satu cincin di dalam jarak gambar (renderDistance - 1), sama dengan hubungan bawaan 5 -> 4.
// Setelah ini panggil ChunkManager.replan() agar chunk dimuat/dibuang sesuai jarak baru.
export function setViewSettings({ lowPoly, fog, render, simulation, fadeMs, smooth, budgetMs, genPerFrame, entityScale, improvedTransparency }) {
  const W = WorldConfig;
  if (render !== undefined) { W.renderDistance = Math.max(2, Math.round(render)); W.chunkDistance = Math.max(1, W.renderDistance - 1); }
  if (simulation !== undefined) W.simulationDistance = Math.max(1, Math.round(simulation));
  if (fadeMs !== undefined) W.chunkFadeMs = Math.max(0, Math.round(fadeMs));
  if (lowPoly !== undefined) W.lowPolyDistance = Math.max(1, Math.round(lowPoly));   // >= jarak render = tidak ada low poly
  if (fog !== undefined) W.fog = !!fog;
  if (smooth !== undefined) W.smoothLighting = !!smooth;
  if (budgetMs !== undefined) W.buildBudgetMs = budgetMs;
  if (genPerFrame !== undefined) W.genPerFrame = Math.max(1, Math.round(genPerFrame));
  if (entityScale !== undefined) W.entityScale = Math.max(0.1, entityScale);
  if (improvedTransparency !== undefined) W.improvedTransparency = !!improvedTransparency;
  DetailChunks = Math.max(0, W.simulationDistance - W.edgeMargin);
  ViewChunks = Math.min(W.renderDistance, W.chunkDistance);
  FogEnd = ViewChunks * W.chunk;
}
