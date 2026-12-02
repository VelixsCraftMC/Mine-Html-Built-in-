export const SkyShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec2 a_position;
    uniform mat4 u_invViewProj;
    out vec3 v_rayDir;

    void main() {
      // Arah pandang = titik far dikurangi titik near (relatif kamera), dinormalkan DI SINI (highp).
      // Dulu vektor sepanjang ~1000 dinormalkan di fragment mediump: dot() = 1e6 melebihi batas fp16 (65504) di GPU HP,
      // elevasi terbaca 0 di seluruh layar -> langit pucat rata tanpa gradasi.
      vec4 farP = u_invViewProj * vec4(a_position, 1.0, 1.0);
      vec4 nearP = u_invViewProj * vec4(a_position, -1.0, 1.0);
      v_rayDir = normalize(farP.xyz / farP.w - nearP.xyz / nearP.w);
      gl_Position = vec4(a_position, 1.0, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision highp float;
    in vec3 v_rayDir;
    uniform vec3 u_sky;   // warna langit di atas
    uniform vec3 u_fog;   // warna kabut = warna cakrawala
    uniform float u_rate; // tinggi kubah / jarak render: porsi kabut = u_rate / sin(elevasi)
    uniform float u_grad; // 1 = gradasi cakrawala; 0 = langit satu warna (di atas cakrawala u_sky, di bawahnya u_fog)
    uniform float u_void; // 0..1: mata di bawah cakrawala dunia -> bagian bawah layar gelap
    uniform vec3 u_voidColor;
    out vec4 fragColor;

    void main() {
      float dy = normalize(v_rayDir).y;   // v_rayDir sudah satuan; normalisasi ulang hanya meredam interpolasi
      // Minecraft: cakram langit dikabuti linear dari mata sampai jarak render. Titik di elevasi e berjarak 16 / sin(e),
      // jadi langit = 1 - u_rate / sin(e) (kabut penuh di cakrawala, memudar halus ke warna langit di atas).
      // Di bawah cakrawala tetap warna kabut, sehingga tepi dunia menyatu dengan kabut blok.
      float t = u_grad > 0.5 ? clamp(1.0 - u_rate / max(dy, 0.001), 0.0, 1.0) : step(0.0, dy);
      vec3 col = mix(u_fog, u_sky, t);
      // Cakram void (Java): di bawah cakrawala, sisi bawah layar gelap; tepinya dilunakkan beberapa derajat
      col = mix(col, u_voidColor, smoothstep(0.0, -0.05, dy) * u_void);
      fragColor = vec4(col, 1.0);
    }
  `
};
