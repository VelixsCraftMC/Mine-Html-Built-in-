// Lapisan aset virtual: berkas di assets/ milik mod (.hm) tampil di jalur yang sama dengan aset bawaan game, tanpa mengubah game.
//   assets/textures/entity/x.png di dalam mod  ->  game yang meminta jalur itu menerima berkas mod
// Berlaku untuk fetch(), new Image().src dan new Audio().src (kode bawaan tidak perlu diubah). Mod yang dimuat belakangan menimpa yang lebih dulu,
// dan menimpa aset bawaan (seperti resource pack). Daftar JSON (index.json, _list.json, _all.json) DIGABUNG, bukan ditimpa:
// mod cukup membawa assets/blockstate/index.json berisi blok barunya.
const MERGEABLE = /(^|\/)(index|_list|_all)\.json$/;
const mounts = [];   // [{ id, pack }] urut pemasangan
let base = null, installed = false, realFetch = null;

function relPath(url) {
  if (typeof url !== "string" || url.startsWith("blob:") || url.startsWith("data:")) return null;
  let abs;
  try { abs = new URL(url, base || document.baseURI).href; } catch (err) { return null; }
  const root = base || new URL(".", document.baseURI).href;
  if (!abs.startsWith(root + "assets/")) return null;
  return decodeURIComponent(abs.slice(root.length).split(/[?#]/)[0]);
}

export function mergeJson(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.concat(b.filter(x => !a.some(y => JSON.stringify(y) === JSON.stringify(x))));
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const out = Object.assign({}, a);
    for (const k of Object.keys(b)) out[k] = k in a ? mergeJson(a[k], b[k]) : b[k];
    return out;
  }
  return b;
}

const owners = path => mounts.filter(m => m.pack.has(path));

export const AssetOverlay = {
  // Dipakai uji (Node): ganti akar jalur dan fetch asli
  configure(o = {}) { if (o.base !== undefined) base = o.base; if (o.fetch) realFetch = o.fetch; },

  // Pasang mod: aset di-materialize (blob: URL) lebih dulu, agar Image.src yang sinkron bisa langsung dipetakan
  async mount(pack) {
    await pack.materialize("assets/");
    this.unmount(pack.manifest.id);
    mounts.push({ id: pack.manifest.id, pack });
  },

  unmount(id) {
    const i = mounts.findIndex(m => m.id === id);
    if (i >= 0) mounts.splice(i, 1);
  },

  ids() { return mounts.map(m => m.id); },

  // URL sinkron untuk Image/Audio: blob: milik mod pemenang, atau null bila bukan aset mod (atau daftar JSON, itu lewat fetch)
  resolve(url) {
    const p = relPath(url);
    if (!p || MERGEABLE.test(p)) return null;
    const o = owners(p);
    return o.length ? o[o.length - 1].pack.urlSync(p) : null;
  },

  rewrite(url) { return (typeof url === "string" && this.resolve(url)) || url; },

  async fetchFor(input, init) {
    const f = realFetch;
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input && input.url;
    const method = (init && init.method) || (input && input.method) || "GET";
    const p = method === "GET" ? relPath(url) : null;
    if (!p) return f(input, init);
    const o = owners(p);
    if (!o.length) return f(input, init);
    if (!MERGEABLE.test(p)) return f(o[o.length - 1].pack.urlSync(p) || await o[o.length - 1].pack.url(p), init);
    let data = null;
    try { const r = await f(input, init); if (r.ok) data = await r.json(); } catch (err) { /* tanpa berkas bawaan */ }
    for (const m of o) data = data === null ? await m.pack.json(p) : mergeJson(data, await m.pack.json(p));
    return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
  },

  // Pasang penambal ke fetch / Image.src / Audio.src. Sekali saja, sebelum aset pertama dimuat.
  install() {
    if (installed) return;
    installed = true;
    if (!realFetch) realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => AssetOverlay.fetchFor(input, init);
    for (const proto of [HTMLImageElement.prototype, HTMLMediaElement.prototype]) {
      const d = Object.getOwnPropertyDescriptor(proto, "src");
      if (!d || !d.set) continue;
      Object.defineProperty(proto, "src", { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, AssetOverlay.rewrite(v)); } });
    }
  }
};
