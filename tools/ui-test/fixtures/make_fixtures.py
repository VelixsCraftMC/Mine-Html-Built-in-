#!/usr/bin/env python3
"""Membuat arsip .hm contoh untuk mods.test.mjs ke folder keluaran: python3 make_fixtures.py <folder>"""
import io, json, os, struct, sys, zipfile, zlib

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def png():
    raw = b"\x00\xff\x00\x00\xff"
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

def mk(name, files, dirs=("src/", "assets/")):
    with zipfile.ZipFile(os.path.join(out, name), "w", zipfile.ZIP_DEFLATED) as z:
        for d in dirs: z.writestr(d, "")
        for k, v in files.items(): z.writestr(k, v)

mk("demo.hm", {
    "mf.json": json.dumps({"id": "demo_mod", "name": "Demo", "version": "1.0.0", "depends": {"cargo-api": "*"}}),
    "src/main.js": "import { A } from './a.js';\nexport default { onLoad(c) { c.out = A; } };",
    "src/a.js": "export const A = 1;",
    "assets/blockstate/index.json": json.dumps({"blocks": ["demo_block"]}),
    "assets/textures/entity/demo/demo.png": png(),
    "icon.png": png()})
mk("lite.hm", {"mf.json": '{"id":"litemod","name":"Lite Mod","version":"0.1.0","depends":{"cargo-api":"*"}}', "src/main.js": "export default { onLoad(c) {} };"})
mk("nomf.hm", {"src/main.js": "x"})
mk("nosrc.hm", {"mf.json": '{"id":"nosrcmod","name":"N","version":"1"}'}, dirs=("assets/",))
mk("evil.hm", {"mf.json": '{"id":"evilmod","name":"E","version":"1"}', "../escape.js": "x"})
