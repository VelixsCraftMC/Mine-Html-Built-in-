// Bintang: kotak kecil (billboard) di bola langit, berputar bersama langit (sumbu Z, sama dengan matahari dan bulan).
// Tiap bintang punya fase dan kecepatan kedip sendiri. Ukuran kotak dijaga minimal u_minPx piksel agar tidak hilang
// di layar kecil. Digambar additive di pass background, jadi hanya terlihat di langit gelap.
export const StarsShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec2 a_corner; // -1..1
    layout(location = 1) in vec3 a_dir;    // arah bintang (satuan), sebelum diputar
    layout(location = 2) in vec4 a_star;   // x setengah ukuran, y fase kedip, z kecepatan kedip (rad/dtk), w kecerahan dasar
    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform float u_angle;    // putaran langit (rad)
    uniform float u_time;     // detik permainan
    uniform float u_visible;  // 0 = siang, 0,25 = malam penuh (Minecraft: warna x alpha = 0,5 x 0,5)
    uniform float u_distance;
    uniform float u_height;   // tinggi framebuffer (piksel)
    uniform float u_minPx;    // ukuran minimal bintang di layar (piksel)
    uniform float u_twinkle;  // kedalaman kedip 0..1
    out vec2 v_uv;
    out float v_alpha;
    out vec3 v_color;

    void main() {
      float c = cos(u_angle), s = sin(u_angle);
      vec3 d = vec3(a_dir.x * c - a_dir.y * s, a_dir.x * s + a_dir.y * c, a_dir.z);
      vec3 axis = abs(d.z) < 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 right = normalize(cross(axis, d));
      vec3 up = cross(d, right);

      // Kedip: dua gelombang sinus bercampur supaya iramanya tidak terasa mekanis
      float w = 0.5 + 0.5 * (0.7 * sin(u_time * a_star.z + a_star.y) + 0.3 * sin(u_time * a_star.z * 2.3 + a_star.y * 1.7));
      float k = 1.0 - u_twinkle * (1.0 - w * w);
      float size = a_star.x * (0.75 + 0.25 * k);

      // Jaga ukuran minimal di layar
      vec4 pc = u_projection * vec4(mat3(u_view) * (d * u_distance), 1.0);
      float px = size * u_projection[1][1] / max(pc.w, 0.001) * u_height;
      float boost = max(1.0, u_minPx / max(px, 0.0001));

      vec3 world = d * u_distance + (right * a_corner.x + up * a_corner.y) * size * boost;
      gl_Position = u_projection * vec4(mat3(u_view) * world, 1.0);

      float horizon = smoothstep(-0.02, 0.14, d.y);           // memudar mendekati cakrawala
      float thin = clamp(px / u_minPx, 0.45, 1.0);            // bintang yang diperbesar sedikit lebih redup
      v_alpha = u_visible * a_star.w * k * horizon * thin;
      float tint = fract(a_star.y * 7.13);                    // sedikit variasi biru-putih-kuning
      v_color = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.95, 0.82), tint);
      v_uv = a_corner;
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    in float v_alpha;
    in vec3 v_color;
    out vec4 fragColor;

    void main() {
      if (v_alpha <= 0.003) discard;
      fragColor = vec4(v_color, v_alpha);
    }
  `
};
