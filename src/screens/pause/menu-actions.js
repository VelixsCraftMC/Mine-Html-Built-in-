import { LINKS } from "./menu-links.js";

// Aksi tombol menu jeda. Tombol yang id-nya ada di sini = aktif; yang tidak ada = disabled (abu-abu, tidak merespons).
// Mengaktifkan tombol lain nanti: tambahkan satu baris, mis.  options: ({ screens }) => screens.push("options")
// Pindah screen ke screen: replace() mengganti menu jeda dengan screen tujuan, jadi tidak ada screen yang menumpuk.
export const ACTIONS = Object.freeze({
  back: ({ screens }) => screens.close("pause"),
  dressing: ({ screens }) => screens.replace("skin"),
  options: ({ screens }) => screens.replace("options"),
  mods: ({ screens }) => screens.replace("mods"),           // daftar mod (CargoApi); Done kembali ke menu jeda
  bug: ({ screens }) => screens.replace("confirm-link", { url: LINKS.bugs }),          // layar konfirmasi buka/salin tautan
  feedback: ({ screens }) => screens.replace("confirm-link", { url: LINKS.feedback })
});
