// Cahaya fajar/senja Minecraft: kipas segitiga di cakrawala sisi matahari, oranye di tengah memudar ke transparan di tepi.
// Geometri (dari LevelRenderer): pusat (100, 0, 0), cincin 17 titik (cos*120, cos*40*alpha, sin*120). u_side = +1 timur, -1 barat.
export const GlowShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec3 a_pos;
    layout(location = 1) in float a_fade; // 1 di pusat, 0 di cincin
    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform float u_side;
    uniform float u_alpha;
    out float v_fade;

    void main() {
      v_fade = a_fade;
      vec3 p = vec3(a_pos.x * u_side, a_pos.y * u_alpha, a_pos.z);
      gl_Position = u_projection * vec4(mat3(u_view) * p, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in float v_fade;
    uniform vec4 u_color;
    out vec4 fragColor;

    void main() {
      fragColor = vec4(u_color.rgb, u_color.a * v_fade);
    }
  `
};
