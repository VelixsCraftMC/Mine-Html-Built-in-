import { PlayerShader } from "./player.js";
import { SkyShader } from "./sky.js";
import { SunShader } from "./sun.js";
import { StarsShader } from "./stars.js";
import { GlowShader } from "./glow.js";
import { CloudShader } from "./cloud.js";
import { NametagShader } from "./nametag.js";
import { BlockShader, BlockSolidShader } from "./block.js";
import { WireShader } from "./wire.js";
import { ShadowShader } from "./shadow.js";
import { ParticleShader } from "./particle.js";
import { CrackShader } from "./crack.js";
import { RainShader } from "./rain.js";

// Shader pack bawaan. Kunci di 'shaders' = nama yang dipakai fitur lewat ShaderPack.create(gl, nama).
export const VulkanGL = {
  id: "shaders.vulkangl",
  name: "VulkanGL",
  version: "1.0",
  shaders: {
    player: PlayerShader,
    sky: SkyShader,
    sun: SunShader,
    stars: StarsShader,
    glow: GlowShader,
    clouds: CloudShader,
    nametag: NametagShader,
    block: BlockShader,
    blockSolid: BlockSolidShader,
    wire: WireShader,
    shadow: ShadowShader,
    particle: ParticleShader,
    crack: CrackShader,
    rain: RainShader
  }
};
