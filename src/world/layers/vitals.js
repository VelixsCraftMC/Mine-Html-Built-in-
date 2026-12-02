// Menjalankan status Survival (ctx.vitals: lapar, regenerasi, jatuh) tiap frame dunia berjalan; membeku saat menu jeda.
// order 40 = sebelum layer blok (50) dan pemain (100), jadi aturan frame ini memakai status terbaru.
export default {
  id: "vitals",
  pass: "scene",
  order: 40,
  create: ctx => ({
    update(dtMs) { ctx.vitals.update(dtMs); }
  })
};
