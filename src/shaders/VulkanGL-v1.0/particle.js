// Partikel billboard bertekstur (asap poof): warna per titik sudah berisi cahaya sel x tint acak.
// Alpha-test tanpa blend (PARTICLE_SHEET_OPAQUE Minecraft).
export const ParticleShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec3 a_position;
    layout(location = 1) in vec2 a_uv;
    layout(location = 2) in vec3 a_color;
    uniform mat4 u_viewProj;
    out vec2 v_uv;
    out vec3 v_color;

    void main() {
      v_uv = a_uv;
      v_color = a_color;
      gl_Position = u_viewProj * vec4(a_position, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    in vec3 v_color;
    uniform sampler2D u_texture;
    out vec4 fragColor;

    void main() {
      vec4 t = texture(u_texture, v_uv);
      if (t.a < 0.1) discard;
      fragColor = vec4(t.rgb * v_color, 1.0);
    }
  `
};
