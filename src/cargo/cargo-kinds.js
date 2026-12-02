import { ScreenRegistry } from "../core/screen/screen-registry.js";
import { ModRegistry } from "../core/mods/mod-registry.js";
import { LayerRegistry } from "../world/layer-registry.js";
import { ControlRegistry } from "../screens/hud/control-registry.js";
import { CommandRegistry } from "../command/command-registry.js";
import { CreativeTabs } from "../features/creative/creative-tabs.js";
import { PostFxRegistry } from "../features/postfx/post-fx-registry.js";

// Jenis isi game yang bisa didaftarkan mod lewat cargo.register(jenis, definisi). Satu jenis = satu registry bawaan,
// jadi mod memakai jalur yang SAMA dengan isi bawaan game (id sama = menimpa; dipulihkan saat mod dilepas).
export const KINDS = Object.freeze({
  screen: ScreenRegistry,     // { id, create(ctx, params), pausesGame? }
  layer: LayerRegistry,       // { id, create(ctx), pass?, order? }  -> juga langsung dipasang ke dunia yang berjalan
  control: ControlRegistry,   // tombol HUD                          -> juga langsung dipasang ke HUD yang berjalan
  command: CommandRegistry,   // { id, run | syntax }
  tab: CreativeTabs,          // tab inventory kreatif
  postfx: PostFxRegistry,     // { id, order?, create(ctx) -> { active(ctx), apply(fx), dispose? } }  -> efek layar penuh (post shader), langsung dipasang ke ctx.postfx
  mod: ModRegistry            // definisi mod (jarang dipakai langsung)
});

// Pemasangan langsung ke game yang sedang berjalan (registry saja hanya berlaku untuk screen/dunia yang dibuat sesudahnya)
export const APPLY = Object.freeze({
  layer: (ctx, def) => { if (ctx.world) ctx.world.insert(def.id, def.create(ctx), { pass: def.pass, order: def.order }); },
  control: (ctx, def) => { const hud = ctx.screens && ctx.screens.get("hud"); if (hud) hud.addControl(def); },
  postfx: (ctx, def) => { if (ctx.postfx) ctx.postfx.add(def.id, def.create(ctx), def.order); }
});

export const REVERT = Object.freeze({
  layer: (ctx, id) => { if (ctx.world) ctx.world.remove(id); },
  control: (ctx, id) => { const hud = ctx.screens && ctx.screens.get("hud"); if (hud) hud.removeControl(id); },
  postfx: (ctx, id) => { if (ctx.postfx) ctx.postfx.remove(id); }
});
