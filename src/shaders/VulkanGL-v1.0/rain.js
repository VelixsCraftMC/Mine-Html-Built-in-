// Garis hujan bertekstur (rain.png): warna per titik = cahaya, alpha per titik = jarak x tingkat hujan x pudar ujung.
// Dicampur (blend) tanpa menulis depth, jadi hanya terhalang blok di depannya.
export const RainShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec3 a_position;
    layout(location = 1) in vec2 a_uv;
    layout(location = 2) in vec4 a_color;
    uniform mat4 u_viewProj;
    out vec2 v_uv;
    out vec4 v_color;

    void main() {
      v_uv = a_uv;
      v_color = a_color;
      gl_Position = u_viewProj * vec4(a_position, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    in vec4 v_color;
    uniform sampler2D u_texture;
    out vec4 fragColor;

    void main() {
      vec4 t = texture(u_texture, v_uv);
      float a = t.a * v_color.a;
      if (a < 0.01) discard;
      fragColor = vec4(t.rgb * v_color.rgb, a);
    }
  `
};
