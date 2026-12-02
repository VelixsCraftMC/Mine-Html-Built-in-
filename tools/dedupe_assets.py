#!/usr/bin/env python3
"""Penghapus PNG ganda MineHTML.  Jalankan dari folder proyek:

    python3 tools/dedupe_assets.py            # simulasi: hanya melaporkan
    python3 tools/dedupe_assets.py --apply    # hapus duplikat + perbarui alias jalur

Berkas PNG yang isinya persis sama (hash SHA-1) dikelompokkan. Satu berkas dipertahankan (urutan abjad pertama),
sisanya dihapus. Jalur yang dihapus dicatat di src/core/assets/asset-alias.js (jalur lama -> jalur yang dipertahankan),
dan semua pemuat gambar GUI memanggil assetUrl() sehingga kode lama/mod yang masih menyebut jalur lama tetap jalan.
Berkas .png.mcmeta ikut dihapus hanya bila isinya sama dengan milik berkas yang dipertahankan.
"""
import hashlib, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
ASSETS = os.path.join(ROOT, "assets")
ALIAS_JS = os.path.join(ROOT, "src", "core", "assets", "asset-alias.js")
MARK = re.compile(r"export const ALIAS = (\{.*?\});", re.S)
apply = "--apply" in sys.argv


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()


def read(path):
    with open(path, "rb") as f:
        return f.read()


def load_alias():
    if not os.path.isfile(ALIAS_JS):
        return {}
    m = MARK.search(open(ALIAS_JS, encoding="utf-8").read())
    return json.loads(m.group(1)) if m else {}


def write_alias(alias):
    os.makedirs(os.path.dirname(ALIAS_JS), exist_ok=True)
    body = ",\n".join(f"  {json.dumps(k)}: {json.dumps(alias[k])}" for k in sorted(alias))
    with open(ALIAS_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write("// DIBUAT OTOMATIS oleh tools/dedupe_assets.py: jalur PNG yang dihapus karena isinya sama -> jalur yang dipertahankan.\n"
                "// Jalur relatif terhadap assets/. Jangan diedit tangan; jalankan ulang alatnya.\n"
                f"export const ALIAS = {{\n{body}\n}};\n")


groups = {}
for dp, _, fn in os.walk(ASSETS):
    for f in fn:
        if f.endswith(".png"):
            p = os.path.join(dp, f)
            groups.setdefault(sha(p), []).append(p)

alias = load_alias()
removed = saved = 0
for paths in groups.values():
    if len(paths) < 2:
        continue
    paths.sort()
    keep = paths[0]
    keep_meta = keep + ".mcmeta"
    for p in paths[1:]:
        meta = p + ".mcmeta"
        same_meta = (os.path.isfile(meta) == os.path.isfile(keep_meta)) and (not os.path.isfile(meta) or read(meta) == read(keep_meta))
        if not same_meta:
            print(f"  LEWATI (mcmeta beda): {os.path.relpath(p, ROOT)}")
            continue
        rel = os.path.relpath(p, ASSETS).replace(os.sep, "/")
        target = os.path.relpath(keep, ASSETS).replace(os.sep, "/")
        print(f"  {rel}  ->  {target}")
        removed += 1
        saved += os.path.getsize(p)
        if apply:
            alias[rel] = target
            os.remove(p)
            if os.path.isfile(meta):
                os.remove(meta)
            lst = os.path.join(os.path.dirname(p), "_list.json")   # daftar berkas vanilla: buang nama yang sudah tidak ada
            if os.path.isfile(lst):
                d = json.load(open(lst, encoding="utf-8"))
                name = os.path.basename(p)
                if name in d.get("files", []):
                    d["files"].remove(name)
                    with open(lst, "w", encoding="utf-8", newline="\n") as f:
                        json.dump(d, f, separators=(",", ":"))

if apply:
    # rantai alias (a -> b -> c) diratakan supaya satu pencarian cukup
    for k in list(alias):
        t, seen = alias[k], {k}
        while t in alias and t not in seen:
            seen.add(t)
            t = alias[t]
        alias[k] = t
    write_alias(alias)
print(f"{'Dihapus' if apply else 'Akan dihapus'}: {removed} berkas ({saved} byte). Alias tercatat: {len(alias) if apply else '-'}")
