#!/usr/bin/env python3
"""Pengemas mod .hm. Jalankan dari folder proyek:

  python3 tools/pack_hm.py mods-src/railguns mods/railguns.hm
  python3 tools/pack_hm.py mods-src/railguns            # keluaran: mods/<nama folder>.hm

Sebuah .hm adalah arsip ZIP biasa. Folder sumbernya wajib punya:
  mf.json   manifest (id, name, version, ...)         src/     kode (titik masuk bawaan src/main.js)
  assets/   berkas aset (wajib ada, boleh hanya berisi satu berkas penanda)
Opsional: class/, library/, folder lain buatan mod, icon.png | icon.webp | icon.jpg.
Teks dikompres (deflate); PNG/OGG/WEBP/JPG disimpan apa adanya (sudah terkompresi).
"""
import json, os, re, sys, zipfile

STORE = {".png", ".ogg", ".webp", ".jpg", ".jpeg", ".mp3", ".woff2"}
ID_RE = re.compile(r"^[a-z][a-z0-9_-]{1,63}$")


def fail(msg):
    print("GAGAL:", msg)
    sys.exit(1)


def pack(src, out):
    if not os.path.isdir(src): fail(f"folder sumber tidak ada: {src}")
    mf_path = os.path.join(src, "mf.json")
    if not os.path.isfile(mf_path): fail("mf.json tidak ada")
    mf = json.load(open(mf_path, encoding="utf-8"))
    for k in ("id", "name", "version"):
        if not mf.get(k): fail(f"mf.json: kolom '{k}' hilang")
    if not ID_RE.match(mf["id"]): fail(f"id tidak valid: {mf['id']}")
    for d in ("src", "assets"):
        if not os.path.isdir(os.path.join(src, d)): fail(f"folder {d}/ wajib ada")
    entry = mf.get("entry", "src/main.js")
    if not os.path.isfile(os.path.join(src, entry)): fail(f"entry tidak ditemukan: {entry}")
    names = []
    for dp, dn, fn in os.walk(src):
        dn[:] = sorted(d for d in dn if not d.startswith("."))
        for f in sorted(fn):
            if f.startswith(".") or f.endswith("~"): continue
            full = os.path.join(dp, f)
            names.append((os.path.relpath(full, src).replace(os.sep, "/"), full))
    names.sort(key=lambda t: (t[0] != "mf.json", t[0]))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with zipfile.ZipFile(out, "w") as z:
        for d in ("src/", "assets/"):
            z.writestr(zipfile.ZipInfo(d, (2026, 1, 1, 0, 0, 0)), b"")
        for rel, full in names:
            ext = os.path.splitext(rel)[1].lower()
            zi = zipfile.ZipInfo(rel, (2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_STORED if ext in STORE else zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, open(full, "rb").read())
    print(f"OK: {out} ({os.path.getsize(out) // 1024} KB, {len(names)} berkas, mod '{mf['id']}' {mf['version']})")


if __name__ == "__main__":
    if len(sys.argv) < 2: fail(__doc__)
    s = sys.argv[1].rstrip("/")
    pack(s, sys.argv[2] if len(sys.argv) > 2 else os.path.join("mods", os.path.basename(s) + ".hm"))
