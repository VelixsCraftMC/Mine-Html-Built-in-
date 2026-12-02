import { EntityItemModels } from "./entity-item-registry.js";

// Memuat model + tekstur entitas sebuah blok (blockstate.entity = { models: { nama: "entity/..." }, textures: { nama: "entity/..." } }).
// Hasil: def.entityData = { models: { nama: json }, images: { nama: gambar } }. Dipakai renderer entitas (mis. chest).
// Gagal memuat satu berkas = entityData null, dan blok tetap bisa dipakai sebagai item.
export async function loadEntityAssets(def, base, readJson, loadImage) {
  const e = def.entityDef;
  try {
    const models = {}, images = {};
    await Promise.all([
      ...Object.entries(e.models || {}).map(async ([k, p]) => { models[k] = await readJson(`${base}models/${p}.json`); }),
      ...Object.entries(e.textures || {}).map(async ([k, p]) => { images[k] = await loadImage(`${base}textures/${p}.png`); })
    ]);
    def.entityData = { models, images };
    EntityItemModels.build(def);   // model 3D untuk ikon, item jatuh, dan blok di tangan (bila fitur entitasnya mendaftar)
  } catch (err) {
    console.warn(`[BlockTypes] entitas "${def.id}" gagal dimuat:`, err);
    def.entityData = null;
    def.itemModel = null;
  }
}
