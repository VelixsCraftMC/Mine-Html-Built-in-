// Penaut modul untuk kode mod di dalam arsip .hm. Modul dimuat dari blob: URL, jadi pernyataan import di kode mod ditulis ulang:
//   "./x.js" "../y.js"      berkas lain di dalam mod yang sama (wajib berekstensi, tanpa impor melingkar)
//   "@game/features/a.js"   modul game (src/features/a.js): instance SAMA dengan yang dipakai game, jadi singleton (BlockTypes, ...) dibagi
//   "@mod/<id>/library/l.js" berkas milik mod lain (mis. library); modnya harus ada (depends)
// Impor dinamis import("...") dengan string literal ikut ditulis ulang. Pernyataan import di dalam komentar diabaikan.
const SPEC = [
  /(\b(?:import|export)\b[^"'`;]*?\bfrom\s*)(["'])([^"'\n]+)\2/g,   // import {a} from "x"  /  export * from "x"
  /(\bimport\s*)(["'])([^"'\n]+)\2/g,                              // import "x"
  /(\bimport\s*\(\s*)(["'])([^"'\n]+)\2/g                          // import("x")
];
const packs = new Map();   // id mod -> HmPackage
const urls = new Map();    // "id:jalur" -> blob: URL modul
let gameBase = null;

// Tandai tiap posisi yang BUKAN kode: di dalam komentar, string, atau template (kata "import" di sana bukan pernyataan import)
function commentMask(src) {
  const mask = new Uint8Array(src.length);
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { const e = src.indexOf("\n", i); const end = e < 0 ? n : e; mask.fill(1, i, end); i = end; }
    else if (c === "/" && d === "*") { const e = src.indexOf("*/", i + 2); const end = e < 0 ? n : e + 2; mask.fill(1, i, end); i = end; }
    else if (c === '"' || c === "'") { const s = i; i++; while (i < n && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1; mask.fill(1, s, Math.min(n, i + 1)); i++; }
    else if (c === "`") { const s = i; i++; while (i < n && src[i] !== "`") i += src[i] === "\\" ? 2 : 1; mask.fill(1, s, Math.min(n, i + 1)); i++; }
    else i++;
  }
  return mask;
}

function dirOf(path) { const i = path.lastIndexOf("/"); return i < 0 ? "" : path.slice(0, i); }

function joinRel(dir, spec) {
  const out = dir ? dir.split("/") : [];
  for (const s of spec.split("/")) {
    if (s === "." || s === "") continue;
    if (s === "..") { if (!out.length) throw new Error(`jalur keluar dari arsip: ${spec}`); out.pop(); } else out.push(s);
  }
  return out.join("/");
}

export const ModLinker = {
  setGameBase(href) { gameBase = href; },
  register(pack) { packs.set(pack.manifest.id, pack); },

  // Lepas modul + blob milik satu mod (mod dilepas / dimuat ulang)
  release(id) {
    for (const [k, u] of Array.from(urls)) if (k.startsWith(id + ":")) { URL.revokeObjectURL(u); urls.delete(k); }
    packs.delete(id);
  },

  // URL modul ES siap di-import() untuk satu berkas JS milik mod
  async link(id, path, chain = []) {
    const key = `${id}:${path}`;
    if (urls.has(key)) return urls.get(key);
    if (chain.includes(key)) throw new Error(`impor melingkar: ${chain.concat(key).map(k => k.split(":")[1]).join(" -> ")}`);
    const pack = packs.get(id);
    if (!pack || !pack.has(path)) throw new Error(`berkas modul tidak ditemukan: ${path}`);
    const src = await pack.text(path), mask = commentMask(src), edits = [];
    const next = chain.concat(key);
    const found = [];   // dikumpulkan dulu (matchAll memakai salinan regex): resolve() bersifat rekursif dan async
    for (const re of SPEC) for (const m of src.matchAll(re)) if (!mask[m.index]) found.push({ start: m.index + m[1].length + 1, spec: m[3] });
    for (const f of found) edits.push({ start: f.start, end: f.start + f.spec.length, to: await this.resolve(id, path, f.spec, next) });
    edits.sort((a, b) => a.start - b.start);
    let out = "", at = 0;
    for (const e of edits) { if (e.start < at) continue; out += src.slice(at, e.start) + e.to; at = e.end; }
    out += src.slice(at);
    const url = URL.createObjectURL(new Blob([out], { type: "text/javascript" }));
    urls.set(key, url);
    return url;
  },

  async resolve(id, path, spec, chain) {
    if (spec.startsWith("@game/")) return new URL("src/" + joinRel("", spec.slice(6)), gameBase || document.baseURI).href;
    if (spec.startsWith("@mod/")) {
      const parts = spec.slice(5).split("/"), other = parts.shift();
      if (!packs.has(other)) throw new Error(`${path}: mod "${other}" tidak ada untuk impor ${spec}`);
      return this.link(other, joinRel("", parts.join("/")), chain);
    }
    if (spec.startsWith("./") || spec.startsWith("../")) return this.link(id, joinRel(dirOf(path), spec), chain);
    return spec;   // URL mutlak / data: / blob: dibiarkan
  }
};
