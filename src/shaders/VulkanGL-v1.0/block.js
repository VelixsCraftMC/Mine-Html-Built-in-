// Blok dunia: posisi dunia + atlas tekstur. Cahaya sisi ala Minecraft (atas 1.0, z 0.8, x 0.6, bawah 0.5),
// dikali a_shade (cahaya langit + ambient occlusion per titik sudut dari mesher) dan u_light (benda tunggal),
// lalu dikaburkan ke warna kabut seperti Minecraft.
//
// Efisiensi: faktor kabut dihitung di vertex shader (linear terhadap jarak, jadi interpolasi sama persis dengan hitungan
// per piksel); fragment hanya satu sampel tekstur + mix. Presisi mediump untuk cahaya/kabut (ALU 16-bit di GPU seluler),
// highp hanya untuk UV atlas. Dua varian: "block" (alpha-test) dan "blockSolid" tanpa discard, yang membiarkan GPU
// memakai early-Z / hidden-surface removal. blockSolid dipilih BlockResources bila atlas tidak punya piksel transparan.
const VERTEX = `#version 300 es
    layout(location = 0) in vec3 a_position;
    layout(location = 1) in vec2 a_uv;
    layout(location = 2) in vec3 a_normal;
    layout(location = 3) in float a_shade;
    uniform mat4 u_projection;
    uniform mat4 u_view;
    uniform float u_light;
    uniform mat3 u_normalMat; // normal model -> dunia (identitas untuk terrain; benda tunggal memakainya agar shading ikut arah dunia)
    uniform vec2 u_fogRange; // x = awal kabut, y = akhir kabut
    out highp vec2 v_uv;
    out mediump float v_light;
    out mediump float v_fog;

    void main() {
      v_uv = a_uv;
      vec3 n = normalize(u_normalMat * a_normal);
      vec3 w = n * n;   // bobot kuadrat: sisi sejajar sumbu = nilai Minecraft persis, sisi miring dicampur halus
      float face = dot(w, vec3(0.6, n.y > 0.0 ? 1.0 : 0.5, 0.8));
      v_light = face * a_shade * u_light;
      vec4 vp = u_view * vec4(a_position, 1.0);
      v_fog = (length(vp.xyz) - u_fogRange.x) / (u_fogRange.y - u_fogRange.x);   // belum di-clamp: tetap linear saat diinterpolasi
      gl_Position = u_projection * vp;
    }
  `;

const fragment = cutout => `#version 300 es
    precision mediump float;
    in highp vec2 v_uv;
    in mediump float v_light;
    in mediump float v_fog;
    uniform sampler2D u_texture;
    uniform vec3 u_fogColor;
    uniform float u_alpha;   // 1 = padat; < 1 saat chunk baru memudar masuk
    out vec4 fragColor;

    void main() {
      vec4 c = texture(u_texture, v_uv);
${cutout ? "      if (c.a < 0.1) discard;\n" : ""}      fragColor = vec4(mix(c.rgb * v_light, u_fogColor, clamp(v_fog, 0.0, 1.0)), u_alpha);
    }
  `;

export const BlockShader = { vertex: VERTEX, fragment: fragment(true) };
export const BlockSolidShader = { vertex: VERTEX, fragment: fragment(false) };
