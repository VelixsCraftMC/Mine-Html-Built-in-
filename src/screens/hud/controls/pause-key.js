// Tombol Esc di komputer: kembali satu tingkat (ScreenManager.back, tujuan diatur `back` di screens/index.js), kalau tidak ada screen yang bisa kembali buka menu jeda. Tanpa tampilan. Esc yang sudah dipakai chat (preventDefault) diabaikan.
export default {
  id: "pause-key",
  type: "custom",
  create(parent, ctx) {
    const onKey = e => {
      if (e.key !== "Escape" || e.defaultPrevented || e.repeat) return;
      e.preventDefault();
      const s = ctx.screens;
      if (!s.back() && !s.has("chat") && !s.has("death")) s.push("pause");
    };
    window.addEventListener("keydown", onKey);
    return { layout() {}, sync() {}, dispose() { window.removeEventListener("keydown", onKey); } };
  }
};
