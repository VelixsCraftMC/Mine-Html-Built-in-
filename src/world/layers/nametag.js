import { isRemoved } from "../../features/death/death-math.js";
import { NametagRenderer } from "../../features/player/nametag/nametag-renderer.js";

// Nama pemain di atas kepala (hanya tampil di orang kedua/ketiga; dilewati di orang pertama)
export default {
  id: "nametag",
  pass: "scene",
  order: 110,
  create(ctx) {
    const tag = new NametagRenderer(ctx.glContext, ctx.options.playerName);
    const unsub = ctx.profile.onChange(p => tag.setName(p.name)); // nama baru dari screen Skin langsung tampil
    return {
      render: camera => { if (!ctx.player.sleeping && !(ctx.player.dead && isRemoved(ctx.player.deathTime))) tag.render(camera, ctx.player); },
      dispose: () => { unsub(); tag.dispose(); }
    };
  }
};
