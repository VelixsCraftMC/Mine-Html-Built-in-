import { Registry } from "../../core/registry/registry.js";
import { ANCHORS } from "./hud-layout.js";

// Definisi kontrol HUD (satu objek = satu tombol):
//   id        string unik
//   type      "button" (default) | "dpad" | "analog" | "custom"
//   modes     (opsional) daftar nilai options.controls.moveControl tempat kontrol ini dibuat (kontrol gerak: dpad / analog / analogFixed); tanpa modes = selalu
//   at        (opsional) { <mode>: { offset, ... } } menimpa penempatan pada mode gerak tertentu
//   icon      nama ikon -> assets/control/<icon>.png (+ <icon>_pressed.png) [button]
//   anchor    salah satu kunci ANCHORS, default "bottom-left"
//   offset    [dx, dy] dalam unit dari anchor (kanan/bawah positif), default [0, 0]
//   size      ukuran dalam unit (default 1)  |  sizePx: ukuran piksel
//   onDown(ctx) / onUp(ctx)   aksi saat jari menyentuh / diangkat
//   isPressed(ctx)            (opsional) status tombol yang digambar tiap frame
//   (desktop tanpa layar sentuh: button dan dpad tidak dibuat; hanya type "custom" yang tampil)
//   order     (opsional) urutan pembuatan
//   pressedIcon:false  tanpa tekstur _pressed (efek mengecil), hitPadPx / marginPx / offsetPx: penyesuaian piksel
//   create(parent, ctx, def)  [custom] mengembalikan { layout(rect), sync(ctx), dispose() }
const TYPES = ["button", "dpad", "analog", "custom"];

function validate(def) {
  const type = def.type || "button";
  if (!TYPES.includes(type)) return `type tidak dikenal: ${type}`;
  if (def.anchor !== undefined && !(def.anchor in ANCHORS)) return `anchor tidak dikenal: ${def.anchor}`;
  if (type === "button" && typeof def.icon !== "string") return "button wajib punya icon (string)";
  if (type === "custom" && typeof def.create !== "function") return "custom wajib punya create()";
  return null;
}

export const ControlRegistry = new Registry("HUD", validate);
