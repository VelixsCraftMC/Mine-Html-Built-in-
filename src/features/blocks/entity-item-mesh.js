import { MeshVao } from "../../shaders/RenderVulkan/mesh-vao.js";
import { TextureLoader } from "../../shaders/RenderVulkan/texture-loader.js";
import { BlockTypes } from "./block-types.js";
import { buildCubeMesh } from "./chunk-mesher.js";
import { ItemAnim } from "../items/index.js";

// Mesh item untuk item jatuh dan blok di tangan: model 3D blok entitas (def.itemModel) bila ada, kalau tidak kubus biasa.
// Model entitas punya tekstur sendiri (mesh.tex); drawItemMesh memasangnya lalu mengembalikan atlas blok.
export function itemMeshFor(gl, res, id) {
  const def = BlockTypes.get(id), model = def && def.itemModel;
  if (model) {
    const mesh = MeshVao.create(gl, model.mesh);
    mesh.tex = TextureLoader.fromCanvas(gl, model.image, null, false);
    mesh.sprite = !!model.sprite;           // item datar (pintu): item jatuh digambar lebih besar dari kubus
    mesh.display = model.display || null;   // transform tampilan per sudut pandang (firstperson / thirdperson)
    if (model.frames) { mesh.frames = model.frames; mesh.animDef = model.animDef; mesh.frameTex = [mesh.tex]; }   // item beranimasi: tekstur per frame dibuat saat dipakai
    return mesh;
  }
  const tile = res.itemTiles[id];
  if (!tile) return null;
  const cube = MeshVao.create(gl, buildCubeMesh(tile));
  cube.display = def.display || null;   // transform tampilan dari model blok / assets/render/index.json (tangan, item jatuh)
  return cube;
}

// Item beranimasi (compass): pasang tekstur frame yang berlaku sekarang; tekstur tiap frame dibuat sekali saat pertama dipakai
function useFrame(gl, mesh) {
  const f = ItemAnim.frameOf(mesh.animDef);
  mesh.tex = mesh.frameTex[f] || (mesh.frameTex[f] = TextureLoader.fromCanvas(gl, mesh.frames[f], null, false));
}

export function drawItemMesh(gl, res, mesh) {
  if (mesh.frames) useFrame(gl, mesh);
  if (!mesh.tex) {   // kubus: sisi belakang tidak digambar (kaca tidak menampakkan sisi dalam). Urutan titik kubus searah jarum jam dari luar.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW);
    MeshVao.draw(gl, mesh);
    gl.frontFace(gl.CCW);
    gl.disable(gl.CULL_FACE);
    return;
  }
  gl.bindTexture(gl.TEXTURE_2D, mesh.tex);
  MeshVao.draw(gl, mesh);
  gl.bindTexture(gl.TEXTURE_2D, res.texture);   // draw berikutnya (kubus biasa) memakai atlas blok lagi
}

export function disposeItemMesh(gl, mesh) {
  if (!mesh) return;
  if (mesh.frameTex) mesh.frameTex.forEach(t => t && TextureLoader.dispose(gl, t));
  else if (mesh.tex) TextureLoader.dispose(gl, mesh.tex);
  MeshVao.dispose(gl, mesh);
}
