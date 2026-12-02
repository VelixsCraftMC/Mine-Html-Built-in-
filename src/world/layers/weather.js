// Menjalankan cuaca tiap frame (tanpa gambar): siklus hujan, lalu tingkat hujan diteruskan ke jam dunia (warna langit/kabut/awan, cahaya).
// order -2 = sebelum layer time (-1), jadi jam dunia frame ini sudah memakai tingkat hujan terbaru.
export default {
  id: "weather",
  pass: "background",
  order: -2,
  create: ctx => ({ update: dt => { ctx.weather.update(dt); ctx.time.setRain(ctx.weather.rain); } })
};
