// Info GPU/peramban untuk kolom kanan F3. Dibaca sekali (getParameter lambat); gagal = "?".
export function readGlInfo(gl) {
  const get = (p, d = "?") => { try { return String(gl.getParameter(p)); } catch (err) { return d; } };
  let vendor = get(gl.VENDOR), renderer = get(gl.RENDERER);
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info"); // nama GPU asli (bila peramban mengizinkan)
    if (ext) { vendor = get(ext.UNMASKED_VENDOR_WEBGL, vendor); renderer = get(ext.UNMASKED_RENDERER_WEBGL, renderer); }
  } catch (err) { /* tetap pakai nilai umum */ }
  return { vendor, renderer, version: get(gl.VERSION) };
}

// "Chrome 120", "Firefox 121", ... dari user agent
export function browserName() {
  const ua = navigator.userAgent || "";
  const m = /(Edg|OPR|Firefox|Chrome|CriOS|Safari)\/(\d+)/.exec(ua);
  if (!m) return "?";
  const n = { Edg: "Edge", OPR: "Opera", CriOS: "Chrome" }[m[1]] || m[1];
  return `${n} ${m[2]}`;
}
