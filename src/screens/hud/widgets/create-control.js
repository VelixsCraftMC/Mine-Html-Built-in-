import { Button } from "./button.js";
import { DPad } from "./dpad.js";
import { Analog } from "./analog.js";

// type: "button" (default) | "dpad" | "custom" (def.create(parent, ctx, def) -> { layout, sync, dispose })
export const createControl = (def, parent, ctx) =>
  def.type === "dpad" ? new DPad(parent, ctx) : def.type === "analog" ? new Analog(parent, ctx, def) : def.type === "custom" ? def.create(parent, ctx, def) : new Button(parent, ctx, def);
