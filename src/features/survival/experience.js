// Pengalaman (XP) ala Minecraft Java: level + progres 0..1 menuju level berikutnya (rumus: minecraft.wiki/w/Experience).
export function xpToNext(level) {
  if (level >= 30) return 9 * level - 158;
  if (level >= 15) return 5 * level - 38;
  return 2 * level + 7;
}

export class Experience {
  constructor(onChange = null) {
    this.level = 0;
    this.progress = 0;       // 0..1
    this.onChange = onChange;
  }

  // Poin XP di dalam level sekarang (angka yang dibaca /xp query ... points)
  get points() { return Math.floor(this.progress * xpToNext(this.level)); }

  reset() { this.level = 0; this.progress = 0; this.touch(); }

  touch() { if (this.onChange) this.onChange(); }

  // Setara Player.giveExperiencePoints: n boleh negatif; level tidak turun di bawah 0
  addPoints(n) {
    this.progress += n / xpToNext(this.level);
    while (this.progress < 0) {
      const f = this.progress * xpToNext(this.level);
      if (this.level <= 0) { this.level = 0; this.progress = 0; break; }
      this.level--;
      this.progress = 1 + f / xpToNext(this.level);
    }
    while (this.progress >= 1) {
      this.progress = (this.progress - 1) * xpToNext(this.level);
      this.level++;
      this.progress /= xpToNext(this.level);
    }
    this.touch();
  }

  // Setara giveExperienceLevels: level turun sampai 0 = progres ikut 0
  addLevels(n) { this.setLevel(this.level + n); }

  setLevel(n) {
    this.level = Math.max(0, n | 0);
    if (this.level === 0 && n < 0) this.progress = 0;
    this.touch();
  }

  // Mengisi poin di level sekarang; false bila n >= poin yang dibutuhkan untuk naik level
  setPoints(n) {
    const need = xpToNext(this.level);
    if (n < 0 || n >= need) return false;
    this.progress = n / need;
    this.touch();
    return true;
  }
}
