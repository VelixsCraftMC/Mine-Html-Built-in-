#!/usr/bin/env python3
"""Pemeriksa struktur MineHTML. Jalankan dari folder proyek:  python3 tools/check_project.py

Memeriksa:
  1. semua import relatif menunjuk file yang ada
  2. batas baris: 400 per file kode, 600 per file screen (nama berakhiran -screen.js)
  3. setiap folder berisi .js punya regis.json valid (id, version)
  4. dependencies di regis.json menunjuk id regis yang ada
  5. ikon tombol HUD (assets/control/<icon>.png dan _pressed.png) tersedia
  6. tidak ada PNG ganda (isi sama) di assets/ -> jalankan tools/dedupe_assets.py --apply
  7. jalur aset literal ("assets/....png|json") di kode menunjuk berkas yang ada (setelah alias)
"""
import hashlib, json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "src")
LIMIT_FILE, LIMIT_SCREEN = 400, 600
IMPORT_RE = re.compile(r'(?:from\s+|import\s+|import\s*\(\s*)"(\.{1,2}/[^"]+)"')   # termasuk impor dinamis import("./x.js") milik screen malas
errors = []

def err(msg): errors.append(msg)
def rel(p): return os.path.relpath(p, ROOT)

regis_ids = {}
dirs_with_js = []
for dp, dn, fn in os.walk(SRC):
    js = [f for f in fn if f.endswith(".js")]
    if js and os.path.abspath(dp) != os.path.abspath(SRC): dirs_with_js.append(dp)
    for f in js:
        path = os.path.join(dp, f)
        text = open(path, encoding="utf-8").read()
        lines = text.count("\n") + 1
        limit = LIMIT_SCREEN if f.endswith("-screen.js") else LIMIT_FILE
        if lines > limit: err(f"{rel(path)}: {lines} baris (batas {limit})")
        for m in IMPORT_RE.finditer(text):
            if not os.path.isfile(os.path.normpath(os.path.join(dp, m.group(1)))):
                err(f"{rel(path)}: import tidak ditemukan -> {m.group(1)}")
    if "regis.json" in fn:
        mp = os.path.join(dp, "regis.json")
        try:
            d = json.load(open(mp, encoding="utf-8"))
            for k in ("id", "version"):
                if k not in d: err(f"{rel(mp)}: kolom '{k}' hilang")
            if "id" in d:
                if d["id"] in regis_ids: err(f"{rel(mp)}: id ganda '{d['id']}'")
                regis_ids[d["id"]] = (mp, d.get("dependencies", []))
        except Exception as e:
            err(f"{rel(mp)}: JSON tidak valid ({e})")

for d in dirs_with_js:
    if not os.path.isfile(os.path.join(d, "regis.json")):
        err(f"{rel(d)}: tidak punya regis.json")

for mid, (mp, deps) in regis_ids.items():
    for dep in deps:
        if dep not in regis_ids: err(f"{rel(mp)}: dependency '{dep}' tidak ada")

ctrl_dir = os.path.join(SRC, "screens", "hud", "controls")
icons = {"up", "down", "left", "right"}  # ikon dpad
if os.path.isdir(ctrl_dir):
    for f in os.listdir(ctrl_dir):
        if f == "index.js" or not f.endswith(".js"): continue
        t = open(os.path.join(ctrl_dir, f), encoding="utf-8").read()
        nop = "pressedIcon: false" in t
        for m in re.finditer(r'(?:icon|alt):\s*"([^"]+)"', t): icons.add(m.group(1) + ("!" if nop else ""))
        for m in re.finditer(r'\btop\("(\w+)"', t): icons.add(m.group(1) + "!")  # top-bar.js: ikon = id, tanpa _pressed
icons |= {"up_left", "up_right", "down_left", "down_right"}  # diagonal d-pad
for i in sorted(icons):
    base = i.rstrip("!")
    need = [base + ".png"] + ([] if i.endswith("!") else [base + "_pressed.png"])
    for n in need:
        if not os.path.isfile(os.path.join(ROOT, "assets", "control", n)): err(f"assets/control/{n} tidak ada")

# 6. PNG ganda
seen = {}
for dp, dn, fn in os.walk(os.path.join(ROOT, "assets")):
    for f in fn:
        if f.endswith(".png"):
            p = os.path.join(dp, f)
            h = hashlib.sha1(open(p, "rb").read()).hexdigest()
            if h in seen:
                a, b = rel(seen[h]), rel(p)
                if not os.path.isfile(seen[h] + ".mcmeta") and not os.path.isfile(p + ".mcmeta"):
                    err(f"PNG ganda: {b} == {a} (jalankan tools/dedupe_assets.py --apply)")
            else:
                seen[h] = p

# 7. jalur aset literal di kode
alias_js = os.path.join(SRC, "core", "assets", "asset-alias.js")
alias = {}
if os.path.isfile(alias_js):
    m = re.search(r"export const ALIAS = (\{.*?\});", open(alias_js, encoding="utf-8").read(), re.S)
    if m: alias = json.loads(m.group(1))
LIT_RE = re.compile(r'"(assets/[\w\-./]+\.(?:png|json|ttf))"')
for dp, dn, fn in os.walk(SRC):
    for f in fn:
        if not f.endswith(".js") or f == "asset-alias.js": continue
        for m in LIT_RE.finditer(open(os.path.join(dp, f), encoding="utf-8").read()):
            path = m.group(1)
            tgt = "assets/" + alias.get(path[len("assets/"):], path[len("assets/"):])
            if not os.path.isfile(os.path.join(ROOT, tgt)): err(f"{rel(os.path.join(dp, f))}: aset tidak ada -> {path}")

if errors:
    print("GAGAL:"); [print("  -", e) for e in errors]; sys.exit(1)
print(f"OK: {len(regis_ids)} regis, {len(dirs_with_js)} folder kode, semua import dan ikon valid")
