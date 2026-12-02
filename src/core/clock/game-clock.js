// Jam permainan: maju hanya saat game berjalan, berhenti selama ada screen dengan pausesGame (menu jeda).
// Semua animasi yang bergantung waktu nyata (awan, fade chunk, ayunan pemain) memakai now/dt di sini, bukan
// performance.now(), supaya ikut membeku saat jeda seperti Minecraft Java. Diatur sekali per frame oleh app.tick.
export const GameClock = {
  now: 0,   // ms permainan sejak mulai (tidak maju saat jeda)
  dt: 0,    // ms frame ini (0 saat jeda)
  advance(dtMs) {
    this.dt = dtMs;
    this.now += dtMs;
  }
};
