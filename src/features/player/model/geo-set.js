// Satu berkas geometry (format Bedrock) berisi tiga model: wide, slim, dan jubah.
// Bone-nya memakai nama camelCase dan lapisan luar berupa bone terpisah (hat, jacket, rightSleeve, ...).
// Di sini semuanya dinormalkan ke bentuk yang dipahami parser mesh: bone "Head"/"Body"/"Right Arm"/... berisi kubus dasar + kubus berinflate.
const WIDE_ID = "geometry.humanoid.custom";
const SLIM_ID = "geometry.humanoid.customSlim";
const CAPE_ID = "geometry.cape";

// nama bone untuk parser -> [bone dasar, bone lapisan luar] di berkas geometry
const PARTS = {
  "Head": ["head", "hat"],
  "Body": ["body", "jacket"],
  "Right Arm": ["rightArm", "rightSleeve"],
  "Left Arm": ["leftArm", "leftSleeve"],
  "Right Leg": ["rightLeg", "rightPants"],
  "Left Leg": ["leftLeg", "leftPants"]
};

export class GeoSet {
  static async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return GeoSet.parse(await res.json());
  }

  // -> { wide, slim, cape }; masing-masing bisa null bila tidak ada di berkas
  static parse(json) {
    const list = json["minecraft:geometry"] || [];
    const find = id => list.find(g => g.description && g.description.identifier === id) || null;
    const wide = find(WIDE_ID), slim = find(SLIM_ID), cape = find(CAPE_ID);
    return {
      wide: wide ? GeoSet.legacy(wide) : null,
      slim: slim ? GeoSet.legacy(slim) : null,
      cape
    };
  }

  static legacy(geo) {
    const byName = {};
    geo.bones.forEach(b => { byName[b.name] = b; });
    const bones = [];
    for (const [name, [base, over]] of Object.entries(PARTS)) {
      const b = byName[base];
      if (!b) continue;
      const cubes = [...(b.cubes || []), ...((byName[over] && byName[over].cubes) || [])];
      bones.push({ name, pivot: b.pivot, cubes });
    }
    return { "minecraft:geometry": [{ description: geo.description, bones }] };
  }

  // Posisi pivot bahu (Y, satuan piksel model) dari bone lengan; wide 22, slim 21,5
  static shoulderY(legacyGeo, fallback = 22) {
    const b = legacyGeo && legacyGeo["minecraft:geometry"][0].bones.find(x => x.name === "Right Arm");
    return b && b.pivot ? b.pivot[1] : fallback;
  }
}
