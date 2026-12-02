// Tata letak menu jeda (Game Menu) ala Minecraft Java, dalam px GUI. x/y dihitung dari kiri-atas tombol "Back to Game".
// Tombol aktif atau tidak ditentukan oleh menu-actions.js: ada aksi = aktif, tidak ada = disabled.
export const MENU_W = 204;          // lebar tombol penuh
export const BTN_H = 20;            // tinggi semua tombol
export const TITLE = "Game Menu";
export const DRESS_W = 80;           // lebar tombol Dressing Room
export const DRESS_GAP = 6;          // jarak menu ke kolom kanan (doll + tombol)
export const DOLL = { h: 92 };       // tinggi doll di atas tombol; lebarnya = DRESS_W
export const DRESS_COMPACT = { x: 62, y: 144 };   // posisi tombol bila kolom kanan tidak muat (di bawah tombol Quit)
export const TITLE_DY = -28;        // judul: selisih y sel teks terhadap tombol pertama
export const TOP_DY = -60;          // tombol pertama: selisih y terhadap tengah layar (menu 140 px tinggi, tetap hampir di tengah)

// label = tombol teks, icon = tombol ikon 20x20 (sprite di assets/gui/sprites/)
export const ITEMS = Object.freeze([
  { id: "back", x: 0, y: 0, w: 204, label: "Back to Game" },
  { id: "advancements", x: 0, y: 24, w: 98, label: "Advancements" },
  { id: "statistics", x: 106, y: 24, w: 98, label: "Statistics" },
  { id: "bug", x: 56, y: 48, w: 20, icon: "pause_menu/bug", tip: "Report Bugs" },
  { id: "feedback", x: 80, y: 48, w: 20, icon: "pause_menu/social_interactions", tip: "Give Feedback" },
  { id: "social", x: 104, y: 48, w: 20, icon: "friends/friends" },
  { id: "report", x: 128, y: 48, w: 20, icon: "pause_menu/player_reporting" },
  { id: "options", x: 0, y: 72, w: 98, label: "Options..." },
  { id: "world_options", x: 106, y: 72, w: 98, label: "World Options..." },
  { id: "mods", x: 0, y: 96, w: 204, label: "Mods" },   // layar Mods (screens/mods), gaya Mod Menu "classic": di atas Quit
  { id: "quit", x: 0, y: 120, w: 204, label: "Save and Quit to Title" },
  // Dressing Room: di kanan menu, tepat di bawah doll pemain (referensi Minecraft "Skin Presets"). Bila layar terlalu sempit
  // untuk kolom kanan, tombol turun ke bawah menu (DRESS_COMPACT) dan doll disembunyikan.
  { id: "dressing", x: 210, y: 96, w: DRESS_W, label: "Dressing Room" }
]);
