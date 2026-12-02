// Mode permainan pemain. "survival" = tidak bisa terbang, ada darah/lapar/XP (features/survival) dan menghancurkan blok butuh waktu;
// "creative" = perilaku normal (terbang opsional, bisa pasang/hancurkan blok);
// "spectator" (Minecraft Java) = terbang bebas tembus blok, badan/tangan/hotbar tidak tampak, tidak bisa
// memasang/menghancurkan blok dan tidak memungut item. Mode baru: tambahkan ke GAME_MODES + cabang di tempat yang membacanya.
export const GAME_MODES = Object.freeze({
  survival: "Survival Mode",
  creative: "Creative Mode",
  spectator: "Spectator Mode"
});

const MAX_LIFT = 512;

// Mengganti mode. Mengembalikan false bila mode tidak dikenal atau sudah aktif.
export function setGameMode(ctx, mode) {
  if (!Object.prototype.hasOwnProperty.call(GAME_MODES, mode)) return false;
  const p = ctx.player;
  if (p.gamemode === mode) return false;
  const wasSpectator = p.spectator;
  p.gamemode = mode;
  p.spectator = mode === "spectator";
  p.survival = mode === "survival";
  ctx.move.sneak = false;
  ctx.move.sprint = false;
  if (p.spectator) {
    p.flying = true;
    p.sneaking = p.crouch = false;
  } else {
    p.flying = wasSpectator && !p.survival; // keluar dari spectator ke Creative tetap melayang; Survival tidak bisa terbang (jatuh)
    if (wasSpectator) liftOutOfBlocks(ctx);
  }
  return true;
}

// Keluar dari spectator di dalam blok: naikkan pemain ke ruang kosong terdekat di atasnya (agar tidak macet di tabrakan)
function liftOutOfBlocks(ctx) {
  const col = ctx.world.getCollider(), p = ctx.player.pos;
  if (!col) return;
  for (let i = 0; i < MAX_LIFT && col.overlaps(p[0], p[1], p[2]); i++) p[1] += 0.25;
  ctx.player.vel[0] = ctx.player.vel[1] = ctx.player.vel[2] = 0;
}
