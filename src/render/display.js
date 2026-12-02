import { RenderTypes } from "./render-types.js";

// Transform tampilan item ala Blockbench: item_display_transforms (atau "display" gaya Java) per slot:
//   thirdperson_righthand / lefthand, firstperson_righthand / lefthand, ground, gui, embedded, fixed
// tiap slot { rotation[3], translation[3] (px model), scale[3] | angka, rotation_pivot[3], scale_pivot[3], fit_to_frame }.
// Slot yang TIDAK ada di model memakai nilai bawaan dari assets/render/index.json ("display"); slot yang ada dipakai apa adanya
// (bagian yang kosong = rotasi 0, geser 0, skala 1), persis seperti yang diekspor Blockbench.
const DEG = Math.PI / 180;
const vec3 = (v, d) => (Array.isArray(v) && v.length >= 3 ? [+v[0] || 0, +v[1] || 0, +v[2] || 0] : d.slice());
const scale3 = v => (typeof v === "number" ? [v, v, v] : Array.isArray(v) && v.length >= 3 ? [+v[0], +v[1], +v[2]] : Array.isArray(v) && v.length ? [+v[0], +v[0], +v[0]] : [1, 1, 1]);

export function normalizeSlot(s) {
  return {
    rotation: vec3(s.rotation, [0, 0, 0]), translation: vec3(s.translation, [0, 0, 0]), scale: scale3(s.scale),
    rotation_pivot: vec3(s.rotation_pivot, [0, 0, 0]), scale_pivot: vec3(s.scale_pivot, [0, 0, 0]), fit_to_frame: !!s.fit_to_frame
  };
}

export const Display = {
  // model = JSON model (item_display_transforms atau display); hasil: objek slot -> transform lengkap
  // sprite = true: bawaan item datar (display_2d) untuk blok bermode ikon 2D
  normalize(model, sprite = false) {
    const src = (model && (model.item_display_transforms || model.display)) || {}, base = sprite ? RenderTypes.display2d : RenderTypes.display, out = {};
    for (const k of new Set([...Object.keys(base), ...Object.keys(src)])) out[k] = normalizeSlot(src[k] || base[k]);
    return out;
  },

  // Nilai bawaan satu slot dari JSON (untuk perbandingan, mis. item jatuh)
  base(slot) { return normalizeSlot(RenderTypes.display[slot] || {}); },

  // Slot gui dinaikkan sedikit (icon.lift di assets/render/index.json, px model) untuk model 3D: bentuk model yang lebih rendah dari
  // kubus (chest, slab) tampak sedikit turun di slot, jadi digeser ke atas.
  lift(gui) {
    const l = +RenderTypes.icon.lift || 0;
    return l ? { ...gui, translation: [gui.translation[0], gui.translation[1] + l, gui.translation[2]] } : gui;
  },

  // Sudut yaw ikon GUI (rad): rotation[1] - 90 pada ruang model, sama dengan chest dan geser
  guiYaw(gui) { return (gui.rotation[1] - 90) * DEG; },

  // Putar m di sekitar pivot (px model; x dan z dibalik bila flip = mesh model entitas yang koordinatnya terbalik).
  // side = +1 / -1: tangan kiri membalik putaran Y dan Z (ItemTransform.apply). mat = Mat4, tmp = vektor sementara.
  rotate(mat, m, rot, pivot, side, flip, tmp) {
    const px = (flip ? -pivot[0] : pivot[0]) / 16, py = pivot[1] / 16, pz = (flip ? -pivot[2] : pivot[2]) / 16, has = px || py || pz;
    if (has) { tmp[0] = px; tmp[1] = py; tmp[2] = pz; mat.translate(m, m, tmp); }
    mat.rotateX(m, m, rot[0] * DEG);
    mat.rotateY(m, m, rot[1] * side * DEG);
    mat.rotateZ(m, m, rot[2] * side * DEG);
    if (has) { tmp[0] = -px; tmp[1] = -py; tmp[2] = -pz; mat.translate(m, m, tmp); }
  },

  // Skala per sumbu (kolom x, y, z matriks), bila scale_pivot tidak nol: skala di sekitar titik itu
  scale(mat, m, scale, pivot, flip, tmp) {
    const px = (flip ? -pivot[0] : pivot[0]) / 16, py = pivot[1] / 16, pz = (flip ? -pivot[2] : pivot[2]) / 16, has = px || py || pz;
    if (has) { tmp[0] = px; tmp[1] = py; tmp[2] = pz; mat.translate(m, m, tmp); }
    for (let i = 0; i < 4; i++) { m[i] *= scale[0]; m[4 + i] *= scale[1]; m[8 + i] *= scale[2]; }
    if (has) { tmp[0] = -px; tmp[1] = -py; tmp[2] = -pz; mat.translate(m, m, tmp); }
  }
};
