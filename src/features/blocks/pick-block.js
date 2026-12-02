import { BlockTypes } from "./block-types.js";

const HOTBAR = 9, STACK = 64;

// Pick block (seperti klik tengah Minecraft): blok yang dibidik diambil ke tangan.
// Sudah di hotbar = pilih slotnya; ada di tas = tukar ke slot terpilih; tidak ada = Creative membuatnya (Survival tidak).
// true bila ada yang berubah.
export function pickBlock(ctx) {
  const L = ctx.world && ctx.world.get ? ctx.world.get("blocks") : null, p = ctx.player, inv = ctx.inventory;
  if (!L || !L.interaction || p.dead || p.spectator || ["inventory", "container", "chat", "sleep", "death"].some(s => ctx.screens.has(s))) return false;
  const hit = L.interaction.aim();
  const id = hit ? L.grid.get(hit.x, hit.y, hit.z) : 0;
  if (!id || !BlockTypes.get(id)) return false;
  const find = (from, to) => { for (let i = from; i < to; i++) if (inv.counts[i] > 0 && inv.ids[i] === id) return i; return -1; };
  let i = find(0, HOTBAR);
  if (i >= 0) { inv.select(i); return true; }
  i = find(HOTBAR, inv.total);
  const cur = inv.selected;
  if (i >= 0) { // tukar isi tas dengan slot hotbar terpilih
    const oid = inv.ids[cur], on = inv.counts[cur];
    inv.set(cur, id, inv.counts[i]);
    inv.set(i, oid, on);
    return true;
  }
  if (p.survival) return false;
  let slot = inv.counts[cur] === 0 ? cur : -1; // Creative: slot kosong terdekat, kalau penuh timpa slot terpilih
  for (let k = 0; slot < 0 && k < HOTBAR; k++) if (inv.counts[k] === 0) slot = k;
  if (slot < 0) slot = cur;
  inv.select(slot);
  inv.set(slot, id, STACK);
  return true;
}
