import { buildGeoIcon } from "../geo-item/geo-icon.js";
import { Display } from "../../render/display.js";
import { parseStairGeo, maskOf, coveredInside } from "./stair-geo.js";
import { BOTTOM, STRAIGHT } from "./stair-config.js";
import { stepQuarters } from "./stair-shape.js";

const TEX = 16;
const QUAD = [0, 1, 2, 0, 2, 3];
const ITEM_FACING = 0;   // item = tangga lurus menghadap utara (sisi tinggi di utara), seperti bone visibility item di addon Bedrock

// Model item tangga dari stairs.geo.json + tekstur: tangga lurus (lempeng + dua seperempat anak tangga), bukan kubus.
// Ikon memakai item_display_transforms.gui milik berkas geo (putaran 135 derajat: sisi tinggi di kiri belakang, anak tangga di kanan depan).
// Mengembalikan { mesh, image, display, icon }, bentuk sama dengan model item bed / geo_item.
export function buildStairItemModel(entityData) {
  const geoJson = entityData.models.geo, geo = parseStairGeo(geoJson, TEX);
  const mask = maskOf(geo, BOTTOM, stepQuarters(ITEM_FACING, STRAIGHT)), faces = [];
  for (const bone of Object.values(geo)) {
    if (!(mask >> bone.bit & 1)) continue;
    for (const f of bone.faces) if (!coveredInside(mask, bone.bit, f.n)) faces.push(f);
  }
  const image = document.createElement("canvas");
  image.width = image.height = TEX;
  const g = image.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(entityData.images.main, 0, 0, TEX, TEX);
  const pos = [], uv = [], nor = [];
  for (const f of faces) {
    for (const i of QUAD) {
      const v = f.verts[i];
      pos.push((8 - v[0]) / 16, (v[1] - 8) / 16, (8 - v[2]) / 16);   // sama dengan geo-item / bed-item: HeldBlock memutar model entitas 180 derajat
      uv.push(f.uv[i][0], f.uv[i][1]);
      nor.push(-f.n[0], f.n[1], -f.n[2]);
    }
  }
  const mesh = { positions: new Float32Array(pos), uvs: new Float32Array(uv), normals: new Float32Array(nor), shades: new Float32Array(pos.length / 3).fill(1) };
  const own = (geoJson["minecraft:geometry"][0].item_display_transforms || {}).gui || { rotation: [30, 135, 0], scale: 0.625 };
  const display = Display.normalize({ item_display_transforms: { gui: own } });
  return { mesh, image, display, icon: buildGeoIcon(faces, image, display.gui) };
}
