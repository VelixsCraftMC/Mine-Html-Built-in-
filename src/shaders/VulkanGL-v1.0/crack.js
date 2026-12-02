// Retakan blok yang sedang dihancurkan (assets/textures/environment/destroy_stage_N.png). Kotak sedikit di luar blok,
// dicampur seperti Minecraft Java (RenderType.crumbling): hasil = 2 * tekstur * warna di belakangnya, jadi abu-abu gelap
// menggelapkan blok dan abu-abu terang sedikit mencerahkan. Piksel hampir transparan (alfa < 0,1) dibuang.
export const CrackShader = {
  vertex: `#version 300 es
    layout(location = 0) in vec3 a_position;
    layout(location = 1) in vec2 a_uv;
    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform vec3 u_offset;
    out vec2 v_uv;

    void main() {
      v_uv = a_uv;
      gl_Position = u_projection * u_view * vec4(a_position + u_offset, 1.0);
    }
  `,
  fragment: `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    uniform sampler2D u_texture;
    out vec4 fragColor;

    void main() {
      vec4 c = texture(u_texture, v_uv);
      if (c.a < 0.1) discard;
      fragColor = vec4(c.rgb, 1.0);
    }
  `
};
