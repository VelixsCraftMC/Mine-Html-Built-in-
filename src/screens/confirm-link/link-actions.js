// Aksi layar konfirmasi tautan. Semuanya dipanggil dari ketukan tombol (gestur pengguna), jadi clipboard dan jendela baru diizinkan browser.
export function openLink(url) {
  try { window.open(url, "_blank", "noopener,noreferrer"); } catch (err) { /* diblokir: abaikan */ }
}

export function copyLink(url) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).catch(() => legacyCopy(url));
      return;
    }
  } catch (err) { /* lanjut ke cara lama */ }
  legacyCopy(url);
}

function legacyCopy(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:-1000px;top:0;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  } catch (err) { /* tidak tersedia: abaikan */ }
}
