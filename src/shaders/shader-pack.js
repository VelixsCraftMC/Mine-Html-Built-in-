import { ShaderProgram } from "./RenderVulkan/shader-program.js";
import { VulkanGL } from "./VulkanGL-v1.0/pack.js";

const packs = new Map([[VulkanGL.id, VulkanGL]]);
const listeners = new Set();
let active = VulkanGL;
let settings = {};
const pool = new Map();   // nama -> [program siap pakai] hasil prewarm (compile paralel di awal)

const isSource = s => s && typeof s.vertex === "string" && typeof s.fragment === "string";

// Pintu tunggal ke shader. Pack buatan mod boleh parsial: shader yang tidak ada diambil dari VulkanGL.
export class ShaderPack {
  // pack: { id, name, version, shaders: { nama: { vertex, fragment } }, bind?(gl, nama, program, frame, settings) }
  static register(pack) {
    const ok = pack && typeof pack.id === "string" && pack.shaders && Object.values(pack.shaders).every(isSource);
    if (!ok) throw new Error("Shader pack tidak valid");
    packs.set(pack.id, pack);
  }

  // Daftar pack untuk layar "Shaders packs...": [{ id, name, version, author?, note?, builtin }]
  static list() {
    return [...packs.values()].map(p => ({ id: p.id, name: p.name, version: p.version, author: p.author, note: p.note, builtin: p === VulkanGL }));
  }

  static get activeId() { return active.id; }
  static get defaultId() { return VulkanGL.id; }

  static use(id) {
    const pack = packs.get(id);
    if (!pack) { console.warn("[ShaderPack] pack tidak dikenal:", id); return false; }
    if (pack === active) return true;
    pool.clear();   // program prewarm milik pack lama tidak berlaku lagi (dibuang bersama konteks / GC driver)
    active = pack; // program yang sudah dibuat dibuat ulang lewat onChange
    listeners.forEach(fn => fn(pack));
    return true;
  }

  // Pemilik program (mis. BlockResources) mendaftar agar membuat ulang programnya saat pack berganti. Mengembalikan fungsi pelepas.
  static onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Pengaturan pack aktif dari Video Settings (light, shadowDark, ...); dibaca pack di bind()
  static setSettings(s) { settings = s || {}; }
  static getSettings() { return settings; }

  // Pack aktif meminta fitur engine (mis. "shadow" = shadow map matahari)?
  static wants(feature) { return !!(active.features && active.features.includes(feature)); }

  // Pack aktif sendiri mendefinisikan shader ini (bukan cadangan dari VulkanGL)? Dipakai untuk memilih varian opsional.
  static has(name) { return !!active.shaders[name]; }

  // Compile paralel program pack aktif di awal: need = { nama: jumlah pemilik }. Hasilnya diambil create() nanti, jadi
  // startup / ganti pack tidak menyendat karena compile berurutan. Gagal = create() compile seperti biasa.
  static prewarm(gl, need) {
    const names = Object.keys(need), list = [], keys = [];
    for (const n of names) {
      const src = active.shaders[n] || VulkanGL.shaders[n];
      if (!src) continue;
      for (let i = 0; i < need[n]; i++) { list.push([src.vertex, src.fragment]); keys.push(n); }
    }
    const out = ShaderProgram.createMany(gl, list);
    out.forEach((p, i) => { if (p) { if (!pool.has(keys[i])) pool.set(keys[i], []); pool.get(keys[i]).push({ pack: active, p }); } });
  }

  static get(name) {
    const src = active.shaders[name] || VulkanGL.shaders[name];
    if (!src) throw new Error(`Shader "${name}" tidak ada di pack mana pun`);
    return src;
  }

  // Dipanggil pemilik program tiap frame setelah useProgram: pack aktif mengisi uniform tambahannya (bila punya).
  static bind(gl, name, program, frame) {
    if (active.bind && active.shaders[name]) active.bind(gl, name, program, frame, settings);
  }

  static create(gl, name) {
    const src = this.get(name), warm = pool.get(name);
    while (warm && warm.length) {   // program hasil prewarm: hanya dipakai bila packnya masih yang aktif
      const w = warm.shift();
      if (w.pack === active && !gl.isContextLost()) return w.p;
      gl.deleteProgram(w.p);
    }
    try {
      return ShaderProgram.create(gl, src.vertex, src.fragment);
    } catch (err) {
      if (active === VulkanGL) throw err;
      // Pack gagal dikompilasi (GPU tidak cocok): kembali ke VulkanGL supaya game tetap jalan
      console.warn(`[ShaderPack] "${active.id}" gagal untuk "${name}", kembali ke VulkanGL:`, err.message);
      active = VulkanGL;   // pemilik program lain tidak diberi tahu: pemanggil memakai program fallback ini; UI membaca activeId
      return ShaderProgram.create(gl, VulkanGL.shaders[name].vertex, VulkanGL.shaders[name].fragment);
    }
  }
}
