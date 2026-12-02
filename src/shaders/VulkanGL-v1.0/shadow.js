// Bayangan bulat di bawah entitas (pemain, item jatuh) seperti Minecraft: assets/entity/shadow.png (alpha)
// dikali kegelapan per quad (tinggi entitas + cahaya tempat).
export const ShadowShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec3 a_position;
    layout(location = 1) in vec2 a_uv;
    layout(location = 2) in float a_alpha;
    uniform mat4 u_projection;
    uniform mat4 u_view;
    out vec2 v_uv;
    out float v_alpha;

    void main() {
      v_uv = a_uv;
      v_alpha = a_alpha;
      gl_Position = u_projection * u_view * vec4(a_position, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    in float v_alpha;
    uniform sampler2D u_texture;
    out vec4 fragColor;

    void main() {
      float a = texture(u_texture, v_uv).a * v_alpha;
      if (a <= 0.004) discard;
      fragColor = vec4(0.0, 0.0, 0.0, a);
    }
  `
};
