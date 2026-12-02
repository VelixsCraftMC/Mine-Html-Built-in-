// Zoom (tombol C): ketuk = masuk mode zoom (animasi zoom in), ketuk lagi = keluar (animasi zoom out). Di mode zoom cubit layar
// mengubah skala (features/zoom/zoom-pinch.js); tanpa cubit, zoom memakai skala terakhir. Di kiri tombol pick, satu baris.
// Aksi saat jari diangkat seperti tombol chat/inventory, jadi satu ketukan = satu perubahan mode. Terpencet = selama mode zoom.
export default {
  id: "zoom",
  icon: "zoom",
  anchor: "bottom-right",
  offset: [-5.75, -2.75],
  isVisible: ({ options }) => options.controls.zoomButton,   // layar Controls
  isPressed: ({ zoom }) => zoom.toggled,
  onUp: ({ zoom }) => zoom.toggle()
};
