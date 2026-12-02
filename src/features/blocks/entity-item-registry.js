// Registry model item untuk blok entitas (chest, dst.): fitur entitas mendaftarkan pembangun model untuk nama entitasnya
// (blockstate properties.entity), jadi kode blok tidak perlu tahu isi tiap fitur.
// Pembangun menerima def.entityData dan mengembalikan { mesh: { positions, uvs, normals, shades }, image: kanvas tekstur, icon: kanvas 32x32 }.
// Hasilnya disimpan di def.itemModel: ikon (hotbar/inventory), item jatuh, dan blok di tangan memakainya (bukan kubus 2D).
const builders = new Map();

export const EntityItemModels = {
  register(name, build) {
    builders.set(name, build);
  },

  build(def) {
    const build = builders.get(def.properties.entity);
    try {
      def.itemModel = build && def.entityData ? build(def.entityData) : null;
    } catch (err) {
      console.warn(`[BlockTypes] model item "${def.id}" gagal dibuat:`, err);
      def.itemModel = null;
    }
  }
};
