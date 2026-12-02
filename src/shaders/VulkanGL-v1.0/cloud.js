import { SkyShader } from "./sky.js";

// Vertex memakai ulang vertex langit (unproject layar -> titik di bidang far, ruang dunia).
// Fragment: tiap piksel menembakkan sinar dari kamera ke bidang awan datar, lalu membaca clouds.png.
export const CloudShader = {
  vertex: SkyShader.vertex,
  fragment: `#version 300 es
      precision highp float; // koordinat dunia besar: mediump terlalu kasar di Android
      in vec3 v_rayDir;
      uniform sampler2D u_texture;
      uniform vec3 u_camPos;   // posisi kamera (dunia)
      uniform vec2 u_cloud;    // x = tinggi awan relatif kamera (blok), y = geseran angin (blok)
      uniform float u_bright;  // kecerahan awan: getCloudColor merah/hijau x gelap void (siang 1, malam kecil, hujan abu-abu)
      uniform vec3 u_tint;     // rasio warna awan terhadap merah (getCloudColor): biru sedikit lebih terang saat senja/malam
      uniform vec2 u_fade;     // x = awal memudar, y = akhir memudar (blok); Cloud Distance
      out vec4 fragColor;

      const float PERIOD = 3072.0;          // 256 sel x 12 blok

      void main() {
        vec3 dir = v_rayDir - u_camPos;   // panjang tidak perlu: hanya rasio dir.xz / dir.y yang dipakai
        if (dir.y <= 0.0 || dir.y * dir.y < 0.0004 * dot(dir, dir)) discard;   // setara normalize(dir).y < 0.02 tanpa akar
        vec2 hor = dir.xz * (u_cloud.x / dir.y);
        float fade = 1.0 - smoothstep(u_fade.x, u_fade.y, length(hor));
        if (fade <= 0.0) discard;
        vec2 uv = fract((u_camPos.xz + hor + vec2(u_cloud.y, 0.0)) / PERIOD);
        if (texture(u_texture, uv).a < 0.5) discard;
        fragColor = vec4(u_tint * (0.96 * u_bright), 0.85 * fade);
      }
  `
};
