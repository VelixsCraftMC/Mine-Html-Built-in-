// Pesan kematian Java Edition (en_us: death.attack.*, death.fell.*). %s = nama pemain.
// Tambah penyebab baru = tambah satu baris; dipanggil dengan DeathState.kill(kunci). Mod menambah lewat cargo.deathMessage(kunci, teks).
export const DeathMessages = {
  generic: "%s died",
  genericKill: "%s was killed",           // /kill
  outOfWorld: "%s fell out of the world", // jatuh ke void
  fall: "%s hit the ground too hard",
  fellHigh: "%s fell from a high place",
  inFire: "%s went up in flames",
  onFire: "%s burned to death",
  lava: "%s tried to swim in lava",
  drown: "%s drowned",
  inWall: "%s suffocated in a wall",
  starve: "%s starved to death",
  cactus: "%s was pricked to death",
  magic: "%s was killed by magic",
  lightningBolt: "%s was struck by lightning"
};

// Daftarkan penyebab kematian baru (mod). Mengembalikan pembatal yang memulihkan pesan semula.
export function registerDeathMessage(key, text) {
  const had = Object.prototype.hasOwnProperty.call(DeathMessages, key), prev = DeathMessages[key];
  DeathMessages[key] = String(text);
  return () => { if (had) DeathMessages[key] = prev; else delete DeathMessages[key]; };
}

export function deathMessage(key, name) {
  const t = DeathMessages[key] || DeathMessages.generic;
  return t.replace("%s", name);
}
