import { DX, DZ, cw, ccw, back, DIR_NAME, BOTTOM, STRAIGHT, INNER_LEFT, INNER_RIGHT, OUTER_LEFT, OUTER_RIGHT } from "./stair-config.js";

// Nama seperempat blok dari dua arah tegak lurus, mis. (utara, timur) -> "north_east" (nama tulang di stairs.geo.json)
export function quarter(a, b) {
  const ns = a % 2 === 0 ? a : b, ew = a % 2 === 0 ? b : a;
  return DIR_NAME[ns] + "_" + DIR_NAME[ew];
}

// StairBlock.getStairsShape. at(x, y, z) = data tangga di sel itu atau null; c = { x, y, z, facing, half }.
export function computeShape(at, c) {
  const f = c.facing, L = ccw(f), turn = o => o && o.half === c.half && (o.facing & 1) !== (f & 1);
  const take = (x, y, z, d) => { const o = at(x + DX[d], y, z + DZ[d]); return !o || o.facing !== f || o.half !== c.half; };   // canTakeShape
  const ahead = at(c.x + DX[f], c.y, c.z + DZ[f]);
  if (turn(ahead) && take(c.x, c.y, c.z, back(ahead.facing))) return ahead.facing === L ? OUTER_LEFT : OUTER_RIGHT;
  const behind = at(c.x - DX[f], c.y, c.z - DZ[f]);
  if (turn(behind) && take(c.x, c.y, c.z, behind.facing)) return behind.facing === L ? INNER_LEFT : INNER_RIGHT;
  return STRAIGHT;
}

// Seperempat "tinggi" (yang menambah anak tangga di atas lempeng) untuk facing f dan bentuk tertentu
export function stepQuarters(f, shape) {
  const L = ccw(f), R = cw(f), B = back(f);
  if (shape === OUTER_LEFT) return [quarter(f, L)];
  if (shape === OUTER_RIGHT) return [quarter(f, R)];
  const out = [quarter(f, L), quarter(f, R)];
  if (shape === INNER_LEFT) out.push(quarter(B, L));
  if (shape === INNER_RIGHT) out.push(quarter(B, R));
  return out;
}

const bounds = name => {   // seperempat -> [x0, z0, x1, z1] (0..1)
  const [ns, ew] = name.split("_");
  return [ew === "east" ? 0.5 : 0, ns === "south" ? 0.5 : 0, ew === "east" ? 1 : 0.5, ns === "south" ? 1 : 0.5];
};

// Kotak tabrakan/seleksi relatif sel: lempeng penuh (bawah, atau atas bila terbalik) + anak tangga di sisi seberangnya.
// Pasangan seperempat digabung jadi satu kotak (setengah blok); tiga seperempat (sudut dalam) = setengah blok + satu seperempat.
function boxes(half, quarters) {
  const slab = half === BOTTOM ? [0, 0, 0, 1, 0.5, 1] : [0, 0.5, 0, 1, 1, 1], y0 = half === BOTTOM ? 0.5 : 0, y1 = y0 + 0.5;
  const q = quarters.map(bounds), box = b => [b[0], y0, b[1], b[2], y1, b[3]];
  const out = [slab];
  if (q.length === 1) out.push(box(q[0]));
  else {
    out.push(box([Math.min(q[0][0], q[1][0]), Math.min(q[0][1], q[1][1]), Math.max(q[0][2], q[1][2]), Math.max(q[0][3], q[1][3])]));
    if (q.length === 3) out.push(box(q[2]));
  }
  return out;
}

const cache = new Map();
// { quarters: [nama...], boxes: [[x0,y0,z0,x1,y1,z1]...] } untuk (half, facing, shape); dihitung sekali
export function shapeData(half, facing, shape) {
  const key = half * 100 + facing * 10 + shape;
  let d = cache.get(key);
  if (!d) { const quarters = stepQuarters(facing, shape); d = { quarters, boxes: boxes(half, quarters) }; cache.set(key, d); }
  return d;
}
