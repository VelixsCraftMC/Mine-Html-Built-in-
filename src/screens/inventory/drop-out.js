import { lookDir } from "../../features/blocks/raycast.js";

const dir = [0, 0, 0];

// Membuang tumpukan yang dibawa ke dunia: keluar dari depan mata searah pandangan (seperti Q di Minecraft).
// Mengembalikan false bila dunia belum punya lapisan item jatuh (tumpukan tetap dianggap terbuang oleh pemanggil).
export function dropStack(ctx, id, n) {
  const layer = ctx.world && ctx.world.get("blocks");
  if (!layer || !layer.drops || !id || n <= 0) return false;
  const p = ctx.player, c = ctx.camera;
  lookDir(dir, c.yaw, c.pitch);
  p.swingQueued = true;   // lengan memukul/mengayun saat membuang, seperti Minecraft Java
  layer.drops.toss(p.pos[0] + dir[0] * 0.3, p.pos[1] + p.eye - 0.3, p.pos[2] + dir[2] * 0.3, dir, id, n);
  return true;
}

// Buang benda di slot hotbar terpilih: satu (whole = false, seperti Q) atau seluruh tumpukan (whole = true, seperti Ctrl+Q).
// Dipakai tombol Drop di HUD dan aksi keyboard. Spectator, pemain mati, dan slot kosong tidak membuang apa pun.
export function dropHeld(ctx, whole) {
  const { inventory: inv, player } = ctx, i = inv.selected, id = inv.selectedBlock();
  if (player.spectator || player.dead || !id) return false;
  const n = whole ? inv.counts[i] : 1;
  if (!dropStack(ctx, id, n)) return false;
  inv.take(i, n);
  return true;
}
