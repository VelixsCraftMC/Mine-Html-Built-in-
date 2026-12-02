// Garis kerangka (outline blok yang dibidik): mesh kubus satuan digeser ke u_offset, satu warna.
// Tebal garis tetap dalam piksel layar (seperti glLineWidth Minecraft Java), tidak mengecil saat jauh:
// a_dir (-1/+1 per sumbu) = arah pelebaran tiap titik sudut; u_thick = setengah tebal garis / panjang fokus (piksel), dikali jarak (w).
export const WireShader = {
  vertex: `#version 300 es
    invariant gl_Position;   // dua lintasan menggambar harus menghasilkan kedalaman identik
    layout(location = 0) in vec3 a_position;
    layout(location = 2) in vec3 a_dir;
    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform vec3 u_offset;
    uniform float u_thick;

    void main() {
      vec3 p = a_position + u_offset;
      float w = (u_projection * u_view * vec4(p, 1.0)).w;
      gl_Position = u_projection * u_view * vec4(p + a_dir * (u_thick * w), 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    uniform vec4 u_color;
    out vec4 fragColor;

    void main() {
      fragColor = u_color;
    }
  `
};
