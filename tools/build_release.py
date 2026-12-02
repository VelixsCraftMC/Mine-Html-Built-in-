#!/usr/bin/env python3
"""Pembuat build rilis MineHTML (kecil). Sumber proyek TIDAK diubah.  Jalankan dari folder proyek:

    python3 tools/build_release.py                    # keluaran: dist/MineHtml_Mini.zip
    python3 tools/build_release.py --out nama.zip     # nama keluaran sendiri
    python3 tools/build_release.py --folder           # keluarkan folder dist/MineHtml_Mini/ (bukan zip)

Yang dilakukan pada salinan sementara:
  - JS di src/ di-minify (esbuild, tanpa bundling: struktur modul dan impor @game/ tetap)
  - JSON / .mcmeta dipadatkan (option.json dibiarkan agar mudah diubah pemain)
  - shader (.fsh .vsh .glsl): komentar dan baris kosong dibuang
  - PNG dikompres ulang tanpa kehilangan piksel (butuh Pillow; dilewati bila tidak ada)
  - tools/, mods-src/, dist/, .git/, node_modules/ tidak ikut dikemas
esbuild dicari di PATH, lalu lewat `npx esbuild` (butuh Node.js). Bila tak ada, JS dikemas apa adanya.
"""
import io, json, os, re, shutil, subprocess, sys, tempfile, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SKIP_DIRS = {"tools", "mods-src", "dist", ".git", "node_modules"}
args = sys.argv[1:]
as_folder = "--folder" in args
out = os.path.join(ROOT, "dist", "MineHtml_Mini" + ("" if as_folder else ".zip"))
if "--out" in args: out = os.path.abspath(args[args.index("--out") + 1])


def copy_tree(dst):
    for dp, dn, fn in os.walk(ROOT):
        if os.path.abspath(dp) == ROOT: dn[:] = [d for d in dn if d not in SKIP_DIRS]
        rel = os.path.relpath(dp, ROOT)
        os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for f in fn:
            if not f.startswith("."): shutil.copy2(os.path.join(dp, f), os.path.join(dst, rel, f))


def esbuild_cmd():
    if shutil.which("esbuild"): return ["esbuild"]
    if shutil.which("npx"): return ["npx", "--yes", "esbuild"]
    return None


def minify_js(work):
    cmd = esbuild_cmd()
    if not cmd: print("PERINGATAN: esbuild tidak ada, JS tidak di-minify"); return
    src = os.path.join(work, "src")
    files = [os.path.join(dp, f) for dp, _, fn in os.walk(src) for f in fn if f.endswith(".js")]
    tmp = os.path.join(work, ".min")
    r = subprocess.run(cmd + files + ["--minify", "--format=esm", "--target=es2022", "--legal-comments=none",
                                      "--outdir=" + tmp, "--outbase=" + src, "--log-level=error"], capture_output=True, text=True)
    if r.returncode: print("PERINGATAN: esbuild gagal, JS dikemas apa adanya:", r.stderr.strip()[:200]); return
    for f in files: shutil.copy2(os.path.join(tmp, os.path.relpath(f, src)), f)
    shutil.rmtree(tmp); print(f"JS di-minify: {len(files)} berkas")


def minify_data(work):
    n = 0
    for dp, _, fn in os.walk(work):
        for f in fn:
            p = os.path.join(dp, f)
            if f.endswith((".json", ".mcmeta")) and f != "option.json":
                try: obj = json.loads(open(p, "rb").read().decode("utf-8-sig"))
                except Exception: continue
                open(p, "wb").write(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()); n += 1
            elif f.endswith((".fsh", ".vsh", ".glsl")):
                t = re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", open(p, encoding="utf-8").read(), flags=re.S))
                lines = [l.strip() for l in t.replace("\r\n", "\n").split("\n") if l.strip()]
                open(p, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n"); n += 1
    print(f"JSON/shader dipadatkan: {n} berkas")


def optimize_png(work):
    try: from PIL import Image
    except ImportError: print("PERINGATAN: Pillow tidak ada, PNG dilewati"); return
    n = 0
    for dp, _, fn in os.walk(work):
        for f in fn:
            if not f.endswith(".png"): continue
            p = os.path.join(dp, f); raw = open(p, "rb").read()
            try:
                im = Image.open(io.BytesIO(raw)); im.load(); buf = io.BytesIO(); kw = {}
                if im.mode == "P" and "transparency" in im.info: kw["transparency"] = im.info["transparency"]
                im.save(buf, "PNG", optimize=True, compress_level=9, **kw)
                im2 = Image.open(io.BytesIO(buf.getvalue())); im2.load()
                if im.mode == im2.mode and im.tobytes() == im2.tobytes() and len(buf.getvalue()) < len(raw):
                    open(p, "wb").write(buf.getvalue()); n += 1
            except Exception: pass
    print(f"PNG dioptimalkan: {n} berkas")


def main():
    work = tempfile.mkdtemp(prefix="minehtml_")
    try:
        copy_tree(work); minify_js(work); minify_data(work); optimize_png(work)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        if as_folder:
            shutil.rmtree(out, ignore_errors=True); shutil.copytree(work, out)
        else:
            with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                for dp, dn, fn in os.walk(work):
                    dn.sort()
                    for f in sorted(fn):
                        p = os.path.join(dp, f); z.write(p, os.path.relpath(p, work))
            print(f"Selesai: {out} ({os.path.getsize(out):,} byte)")
    finally:
        shutil.rmtree(work, ignore_errors=True)


main()
