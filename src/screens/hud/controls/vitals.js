import { VitalsBars } from "../widgets/vitals-bars.js";

// Bar Survival (hati, lapar, XP + level) tepat di atas hotbar. Hanya tampil di mode Survival; data dari ctx.vitals.
export default {
  id: "vitals",
  type: "custom",
  anchor: "bottom-center",
  size: 1,
  create: (parent, ctx) => new VitalsBars(parent, ctx)
};
