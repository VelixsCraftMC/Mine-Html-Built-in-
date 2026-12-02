// Tangan orang pertama membersihkan depth buffer (agar tidak menembus dinding) SESUDAH dunia digambar, padahal efek layar
// (post-processing) butuh depth dunia utuh. PostFx memasang fn selama menggambar ke framebuffer efek; renderer tangan memanggil
// DepthKeep.snap() tepat sebelum gl.clear(DEPTH_BUFFER_BIT), sehingga depth dunia disalin dulu dan dibaca shader (bukan depth yang sudah kosong).
// Depth tangan (yang tersisa di depth scene setelah clear) kemudian digabung ke salinan itu oleh PostFx (markHand), jadi
// bola/sinar efek layar tidak menimpa tangan, tetapi tangan tetap terkena warna efek.
export const DepthKeep = {
  fn: null,
  snap() { if (this.fn) this.fn(); }
};
