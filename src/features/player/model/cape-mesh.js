import { BoxBuilder } from "./box-builder.js";
import { PX } from "./model-const.js";

// Titik gantung jubah di model (sama dengan CAPE_PIVOT di player-pose): tengah leher, di permukaan punggung
const POSE_PIVOT = [0, 24, 2];

export class CapeMesh {
  // geo (opsional): geometry "geometry.cape" dari berkas geometry; tanpa itu memakai kotak jubah bawaan
  static build(geo = null) {
    const bone = geo && geo.bones.find(b => b.name === "cape" && b.cubes && b.cubes.length);
    return bone ? CapeMesh.fromBone(geo, bone) : CapeMesh.fallback();
  }

  // Kubus jubah dari geometry: relatif pivot bone, diputar sesuai rotation Y bone (Bedrock: 180), lalu digeser ke titik gantung pose
  static fromBone(geo, bone) {
    const tw = geo.description.texture_width || 64;
    const th = geo.description.texture_height || 32;
    const pivot = bone.pivot || [0, 24, 3];
    const out = BoxBuilder.create();
    bone.cubes.forEach(c => BoxBuilder.addBedrockCube(out, c, pivot, tw, th));
    const mesh = BoxBuilder.finish(out);
    const rad = ((bone.rotation ? bone.rotation[1] : 0) * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const dx = (pivot[0] - POSE_PIVOT[0]) * PX, dy = (pivot[1] - POSE_PIVOT[1]) * PX, dz = (pivot[2] - POSE_PIVOT[2]) * PX;
    const rot = (arr, shift) => {
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i], z = arr[i + 2];
        arr[i] = x * cos - z * sin + (shift ? -dx : 0);     // X model dicerminkan terhadap Bedrock, jadi pergeseran X ikut dibalik
        arr[i + 1] += shift ? dy : 0;
        arr[i + 2] = x * sin + z * cos + (shift ? dz : 0);
      }
    };
    rot(mesh.positions, true);
    rot(mesh.normals, false);
    return mesh;
  }

  static fallback() {
    const out = BoxBuilder.create();
    // Kotak jubah Minecraft 10x16x1 piksel, tepi atas di y=0, tekstur 64x32
    BoxBuilder.addBox(out, -5 * PX, -16 * PX, -1 * PX, 5 * PX, 0, 0, 0, 0, 10, 16, 1, 64, 32);
    const mesh = BoxBuilder.finish(out);

    // Putar 180 derajat sumbu Y: sisi logo menghadap keluar dari punggung pemain
    for (const arr of [mesh.positions, mesh.normals]) {
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = -arr[i];
        arr[i + 2] = -arr[i + 2];
      }
    }
    return mesh;
  }
}
