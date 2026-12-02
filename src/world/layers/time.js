// Menjalankan jam dunia tiap frame (tanpa gambar). order -1 = berjalan sebelum layer lain di update().
export default { id: "time", pass: "background", order: -1, create: ctx => ({ update: dt => ctx.time.update(dt) }) };
