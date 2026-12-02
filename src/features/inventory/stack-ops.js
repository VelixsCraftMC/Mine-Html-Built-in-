const MAX_STACK = 64;
const HOTBAR = 9;
const SLOTS = 36;

// Operasi tumpukan murni data (tanpa DOM) untuk layar inventory: sebar merata, kumpulkan sejenis, pindah hotbar <-> tas.
// Semuanya bekerja langsung pada Inventory; kursor (tumpukan yang dibawa) diatur pemanggil.
export const StackOps = {
  // Slot i bisa menerima item id? (kosong, atau sejenis dan belum penuh)
  canJoin(inv, i, id) {
    return inv.counts[i] === 0 || (inv.ids[i] === id && inv.counts[i] < MAX_STACK);
  },

  // Ada tumpukan sejenis (id) di inventory?
  hasAny(inv, id) {
    for (let i = 0; i < SLOTS; i++) if (inv.counts[i] > 0 && inv.ids[i] === id) return true;
    return false;
  },

  // Sebar merata (seret kiri Minecraft): tiap slot dapat floor(total / jumlah slot), dibatasi sisa ruang slot itu.
  // Mengembalikan { put: Map(slot -> isi akhir), left: sisa yang tetap di kursor }
  spreadPlan(inv, id, total, slots) {
    const per = Math.floor(total / slots.length), put = new Map();
    let used = 0;
    for (let k = 0; k < slots.length; k++) {
      const i = slots[k], have = inv.counts[i] > 0 && inv.ids[i] === id ? inv.counts[i] : 0;
      const add = Math.min(per, MAX_STACK - have);
      put.set(i, have + add);
      used += add;
    }
    return { put, left: total - used };
  },

  // Klik 2x = tumpuk: kumpulkan semua tumpukan sejenis ke kursor sampai penuh (yang belum penuh diambil dulu).
  // Mengembalikan true bila kursor bertambah.
  gather(inv, cur) {
    if (cur.empty || cur.n >= MAX_STACK) return false;
    const id = cur.id;
    let n = cur.n;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < SLOTS && n < MAX_STACK; i++) {
        const c = inv.counts[i];
        if (c === 0 || inv.ids[i] !== id || (pass === 0) === (c === MAX_STACK)) continue;
        const take = Math.min(c, MAX_STACK - n);
        inv.set(i, id, c - take);
        n += take;
      }
    }
    if (n === cur.n) return false;
    cur.set(id, n);
    return true;
  },

  // Klik 2x = pindah: dari hotbar ke tas utama atau sebaliknya (gabung ke sejenis dulu, lalu slot kosong).
  // from = slot asal. Mengembalikan sisa yang tak muat.
  quickMove(inv, from, id, n) {
    const a = from < HOTBAR ? HOTBAR : 0, b = from < HOTBAR ? SLOTS : HOTBAR;
    for (let i = a; i < b && n > 0; i++) {
      if (inv.counts[i] === 0 || inv.ids[i] !== id || inv.counts[i] >= MAX_STACK) continue;
      const put = Math.min(n, MAX_STACK - inv.counts[i]);
      inv.set(i, id, inv.counts[i] + put);
      n -= put;
    }
    for (let i = a; i < b && n > 0; i++) {
      if (inv.counts[i] !== 0) continue;
      const put = Math.min(n, MAX_STACK);
      inv.set(i, id, put);
      n -= put;
    }
    return n;
  }
};
