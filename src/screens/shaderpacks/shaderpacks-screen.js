import { UiScreen, text, heading, buttonRow, slider, space } from "../../ui/ui-kit.js";
import { ShaderPack } from "../../shaders/shader-pack.js";

const onOff = v => (v ? "ON" : "OFF");

// Slider pengaturan pack Miniature. key = kolom video.* di option-schema; unit = akhiran teks
const MINI_SLIDERS = [
  { key: "shaderLight", name: "Light Brightness", min: 0, max: 200, step: 5, unit: "%", tip: "How strong sun and moon light is (LIGHT_BRIGHTNESS). Default 90%." },
  { key: "shaderShadowDark", name: "Shadow Darkness", min: 0, max: 100, step: 5, unit: "%", tip: "How dark the unlit side of the world gets (SHADOW_DARKNESS). Default 0%." },
  { key: "shaderShadowBlue", name: "Shadow Blueness", min: 0, max: 50, step: 5, unit: "%", tip: "Blue tint in the shade (SHADOW_BLUENESS). Default 20%." },
  { key: "shaderShadowDist", name: "Shadow Distance", min: 32, max: 160, step: 16, unit: " blocks", tip: "How far from you shadows are drawn (shadowDistance). Lower is faster. Default 96." },
  { key: "shaderFog", name: "Fog Strength", min: 0, max: 10, step: 1, unit: "", tip: "How close fog starts at dawn and dusk (OVERWORLD_FOG_MAX_SLIDER). 0 = far, 10 = close. Default 7." }
];

// Layar "Shaders packs..." (Video Settings > GPU & Graphics). Daftar pack dari ShaderPack.list(): satu tombol per pack,
// yang aktif bertanda. Memilih pack membuat ulang program blok seketika (tanpa mulai ulang). Pengaturan pack tampil
// di bawah daftar bila pack yang dipilih punya pengaturan (sekarang: Miniature). Nilai disimpan lewat ctx.video.
export class ShaderPacksScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Shaders packs", footer: "bottom" });
    this.build();
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.replace("video") }]);
  }

  current() {
    const v = this.ctx.video.shaderPack;
    return v === "off" ? ShaderPack.defaultId : v;
  }

  build() {
    const v = this.ctx.video, rows = [];
    rows.push(heading("Shader pack"));
    for (const p of ShaderPack.list()) {
      const id = p.builtin ? "off" : p.id;
      rows.push(buttonRow([{
        label: p.builtin ? `${p.name} (default)` : `${p.name} ${p.version}`,
        selected: () => v.shaderPack === id,
        onClick: () => { v.setShaderPack(id); this.build(); this.refresh(); }
      }]));
      if (p.note) rows.push(text(p.note, { color: "gray", align: "left" }));
    }

    if (v.shaderPack === "miniature") {
      rows.push(heading("Miniature settings"));
      for (const s of MINI_SLIDERS) {
        rows.push(slider({
          min: s.min, max: s.max, step: s.step, tip: s.tip,
          value: () => v.shaderOpt(s.key),
          fmt: n => `${s.name}: ${n}${s.unit}`,
          set: n => v.setShaderOpt(s.key, n)
        }));
      }
      rows.push(buttonRow([
        { label: () => "Shadows: " + onOff(v.shaderOpt("shaderShadows")), onClick: () => v.setShaderOpt("shaderShadows", !v.shaderOpt("shaderShadows")),
          tip: "Sun and moon shadows (ENABLE_SHADOWS). Costs one extra draw of nearby terrain, so turn it off on a slow phone." },
        { label: () => "Shadow Resolution: " + v.shaderOpt("shaderShadowRes"), enabled: () => v.shaderOpt("shaderShadows"),
          onClick: () => { const l = [512, 1024, 2048]; v.setShaderOpt("shaderShadowRes", l[(l.indexOf(v.shaderOpt("shaderShadowRes")) + 1) % l.length]); },
          tip: "Shadow map size. 512 is fast and blocky, 2048 is sharp but heavy. Default 1024." }
      ]));
      rows.push(buttonRow([{
        label: () => "Flat Lighting: " + onOff(v.shaderOpt("shaderFlat")),
        onClick: () => v.setShaderOpt("shaderFlat", !v.shaderOpt("shaderFlat")),
        tip: "ON = faces are lit only by the sun and sky, like the original pack's default. OFF = classic Minecraft side shading."
      }]));
    }

    rows.push(space(6), text("Packs replace the shader of world blocks. Anything a pack does not have uses the default pack.", { color: "gray", align: "left" }));
    this.setBody(rows);
  }
}
