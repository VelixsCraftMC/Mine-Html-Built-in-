// Aksi tombol layar kematian. Id yang ada di sini = aktif (setelah jeda 1 detik); yang tidak ada = disabled.
// "Title Screen" sengaja belum punya aksi (layar judul belum ada), jadi tetap disabled.
// Nanti: tambah satu baris, mis.  title: ({ screens }) => screens.open("title")
export const ACTIONS = Object.freeze({
  respawn: ({ death }) => death.respawn()
});
