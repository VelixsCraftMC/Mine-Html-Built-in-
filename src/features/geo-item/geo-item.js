import { EntityItemModels } from "../blocks/entity-item-registry.js";
import { parseGeo } from "./geo-faces.js";
import { buildGeoIcon } from "./geo-icon.js";

// Item bergeometri Bedrock: blockstate dengan properties.entity = "geo_item" dan entity.models.normal = model .geo.json
// (boleh berisi "display" ala model Java: gui, firstperson_*hand, thirdperson_*hand, ground, fixed) + entity.textures.normal.
// Hasilnya sama bentuknya dengan model item chest: mesh 3D untuk tangan / item jatuh dan ikon GUI. Konversi ke ruang kita sama dengan chest
// (X dan Z dibalik; HeldBlock memutar model entitas 180 derajat lagi).
const QUAD = [0, 1, 2, 0, 2, 3];
const DEFAULT_GUI = { rotation: [30, 225, 0], translation: [0, 0, 0], scale: 0.625 };

// Tanpa skala di display = skala 1 (bawaan model Java builtin/entity), bukan skala blok 0,4
function normalizeDisplay(src) {
  const d = {};
  for (const k of Object.keys(src || {})) d[k] = Object.assign({}, src[k]);
  for (const k of ["firstperson_righthand", "firstperson_lefthand"]) {
    if (!d[k]) d[k] = {};
    if (!d[k].scale) d[k].scale = [1, 1, 1];
  }
  return d;
}

export function buildGeoItemModel(entityData) {
  const geo = entityData.models.normal, img = entityData.images.normal;
  const { faces, texW, texH } = parseGeo(geo);
  const image = document.createElement("canvas");
  image.width = texW; image.height = texH;
  const g = image.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, texW, texH);
  const pos = [], uv = [], nor = [];
  for (const f of faces) {
    for (const i of QUAD) {
      const v = f.verts[i];
      pos.push((8 - v[0]) / 16, (v[1] - 8) / 16, (8 - v[2]) / 16);
      uv.push(f.uv[i][0], f.uv[i][1]);
      nor.push(-f.n[0], f.n[1], -f.n[2]);
    }
  }
  const mesh = {
    positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor),
    shades: new Float32Array(pos.length / 3).fill(1)
  };
  const display = normalizeDisplay(geo.display);
  return { mesh, image, display, icon: buildGeoIcon(faces, image, display.gui || DEFAULT_GUI) };
}

EntityItemModels.register("geo_item", buildGeoItemModel);
