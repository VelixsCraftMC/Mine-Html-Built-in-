import { WorldConfig as W } from "./config.js";
import { BlockTint } from "./block-tint.js";
import { loadEntityAssets } from "./block-entity-assets.js";
import { RenderTypes } from "../../render/render-types.js";
import { Display } from "../../render/display.js";
import { buildModelData, buildModelItem } from "../../render/model-item.js";
import { buildSpriteItem } from "../../render/sprite-item.js";
import { ItemAnim } from "../items/index.js";

const ASSET = "assets/";
const TILE_FALLBACK = 16;

// Cadangan bila assets/blockstate gagal dimuat (mis. dibuka tanpa server): dirt bawaan.
const FALLBACK = [{
  id: "dirt", name: "Dirt", properties: { solid: true, hardness: 0.5, drops: "dirt" },
  tex: { top: "block/dirt", side: "block/dirt", bottom: "block/dirt" }, tint: {}, itemTint: null, rotations: [0]
}];

async function readJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function loadImage(url) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { // tekstur hilang: kotak ungu-hitam seperti Minecraft
      console.warn("[BlockTypes] tekstur gagal dimuat:", url);
      const c = document.createElement("canvas");
      c.width = c.height = TILE_FALLBACK;
      const g = c.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, 16, 16);
      g.fillStyle = "#f800f8"; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8);
      resolve(c);
    };
    img.src = url;
  });
}

// Membaca satu blockstate: assets/blockstate/<nama>.json -> model (assets/models/<model>.json) -> tekstur.
// Model yang didukung: block/cube_all (textures.all) atau block/cube_bottom_top (top/bottom/side).
// Tambahan model: textures.overlay (digambar di atas sisi samping), textures.particle (tekstur pecahan),
// tint { top|side|bottom|overlay: nama colormap } = warna biome, item_tint { temperature, downfall } = warna tetap bentuk item.
// variants[""] boleh berupa daftar { model, y }: satu dipilih acak per posisi blok (y = putaran 0/90/180/270).
async function readBlock(name) {
  const st = await readJson(`${ASSET}blockstate/${name}.json`);
  const variants = st.variants || {};
  const entry = variants[""] || Object.values(variants)[0];
  const list = (Array.isArray(entry) ? entry : [entry]).filter(v => v && typeof v.model === "string");
  if (list.length === 0) throw new Error(`blockstate "${name}" tanpa model`);
  const model = await readJson(`${ASSET}models/${list[0].model}.json`);
  const t = model.textures || {};
  const props = st.properties || {};
  const hasElements = Array.isArray(model.elements) && model.elements.length > 0;
  // Model Blockbench (elements) boleh tanpa top/side/bottom: tile dunia/partikel memakai textures.particle atau tekstur pertama
  const any = t.particle || t.all || Object.values(t).find(v => typeof v === "string" && !v.startsWith("#")) || null;
  const tex = { top: t.top || t.all || (hasElements ? any : null), side: t.side || t.all || (hasElements ? any : null),
    bottom: t.bottom || t.all || (hasElements ? any : null), overlay: t.overlay || null, particle: t.particle || null };
  if (!tex.top || !tex.side || !tex.bottom) throw new Error(`model "${list[0].model}" kurang tekstur`);
  const rotations = list.map(v => (((v.y || 0) / 90) | 0) & 3);
  const render = RenderTypes.resolve(props, hasElements, !!st.entity);
  const iconPath = props.icon_texture || t.icon || null;
  const sprite = !!iconPath && (props.icon_mode || RenderTypes.icon.mode) === "2d";   // blok 2D: sprite datar di slot, tangan, dan tanah
  return { id: st.id || name, name: st.name || name, properties: props, tex,
    tint: model.tint || {}, itemTint: model.item_tint || null, rotations, entityDef: st.entity || null,
    render, display: Display.normalize(model, sprite), sprite, modelSrc: render.generic ? { model, images: {} } : null,
    iconPath,
    ao: props.ambient_occlusion !== undefined ? !!props.ambient_occlusion : model.ambientocclusion !== undefined ? !!model.ambientocclusion : render.ao };
}

// Daftar blok dari blockstate. ID angka 1.. mengikuti urutan assets/blockstate/index.json (0 = udara).
// Dipakai bersama: dunia (mesh), hotbar (ikon), partikel. load() dipanggil sekali saat app init.
class BlockTypeRegistry {
  constructor() {
    this.defs = [null];       // defs[numId] -> { numId, id, name, properties, faces, itemFaces, particle, rotations }
    this.byName = new Map();
    this.cullSame = new Uint8Array(256); // cullSame[numId] = 1 bila jenis render-nya cull_same (kaca): sisi antar blok sama dibuang
    this.opaque = new Uint8Array(256).fill(1); // opaque[numId] = 0 bila properties.opaque === false (tidak menutup sisi tetangga)
    this.images = new Map();  // path tekstur ("block/dirt") atau tile jadi ("grass_block/top#world") -> gambar/kanvas
    this.ready = null;
  }

  load() {
    if (!this.ready) this.ready = this.doLoad();
    return this.ready;
  }

  async doLoad() {
    let raws = [];
    await RenderTypes.load(readJson);   // assets/render/index.json: jenis render + transform bawaan (sebelum blockstate dibaca)
    try {
      const index = await readJson(`${ASSET}blockstate/index.json`);
      const list = Array.isArray(index.blocks) ? index.blocks : [];
      const res = await Promise.all(list.map(n => readBlock(n).catch(err => {
        console.warn(`[BlockTypes] blockstate "${n}" dilewati:`, err);
        return null;
      })));
      raws = res.filter(Boolean);
    } catch (err) {
      console.warn("[BlockTypes] index blockstate gagal dimuat:", err);
    }
    if (raws.length === 0) raws = FALLBACK;
    raws.forEach(r => this.add(r));
    await Promise.all(this.defs.map(d => (d && d.entityDef ? loadEntityAssets(d, ASSET, readJson, loadImage) : null)));
    const paths = new Set(), tints = new Set();
    this.defs.forEach(d => {
      if (!d) return;
      Object.values(d.tex).forEach(p => p && paths.add(p));
      if (d.iconPath) paths.add(d.iconPath);
      if (d.modelSrc) Object.values(d.modelSrc.model.textures || {}).forEach(p => typeof p === "string" && !p.startsWith("#") && paths.add(p));
      Object.values(d.tint).forEach(n => tints.add(n));
    });
    const raw = new Map();   // gambar asli per tekstur, sebelum diberi warna
    await Promise.all([...paths].map(async p => raw.set(p, await loadImage(this.textureUrl(p)))));
    await BlockTint.prepare(W.biome, tints);
    this.defs.forEach(d => d && this.bake(d, raw));
    this.defs.forEach(d => d && this.finishRender(d, raw));
    return this;
  }

  // Menyusun tile jadi tiap blok: faces = di dunia (warna biome), itemFaces = item/hotbar/tangan (warna tetap bila ada item_tint)
  bake(d, raw) {
    d.faces = this.bakeFaces(d, raw, "world", null);
    d.itemFaces = d.itemTint ? this.bakeFaces(d, raw, "item", d.itemTint) : d.faces;
    d.particle = d.tex.particle || d.faces.side;
    if (d.tex.particle) this.images.set(d.particle, raw.get(d.particle));
  }

  // Bagian jenis render: gambar ikon 2D, data + item model untuk blok bentuk "model" (render/model-item.js)
  finishRender(d, raw) {
    d.iconImage = d.iconPath ? raw.get(d.iconPath) || null : null;
    ItemAnim.slice(d);   // properties.animation: atlas tegak -> def.frames; iconImage = frame 0
    if (d.sprite && d.iconImage && !d.itemModel && !d.entityDef) d.itemModel = buildSpriteItem(d.iconImage, d.display);   // 2D: sprite diekstrusi 1 px di tangan / tanah
    if (d.itemModel && d.frames) { d.itemModel.frames = d.frames; d.itemModel.animDef = d; }   // item beranimasi: tekstur tangan/tanah ganti per frame
    if (!d.modelSrc) return;
    for (const [k, p] of Object.entries(d.modelSrc.model.textures || {})) if (typeof p === "string" && raw.has(p)) d.modelSrc.images[k] = raw.get(p);
    d.modelData = buildModelData(d.modelSrc);
    if (d.modelData && !d.itemModel) d.itemModel = buildModelItem(d.modelData);
    d.modelSrc = null;
  }

  // fixed null = warna biome dunia; { temperature, downfall } = warna tetap. Mengembalikan { top, side, bottom } -> kunci di images.
  bakeFaces(d, raw, tag, fixed) {
    const t = d.tex, faces = {};
    const color = n => !n ? null : fixed ? BlockTint.color(n, fixed.temperature, fixed.downfall) : BlockTint.biomeColor(n);
    for (const k of ["top", "side", "bottom"]) {
      const over = k === "side" ? t.overlay : null;
      const cb = color(d.tint[k]);
      if (!cb && !over) { faces[k] = t[k]; this.images.set(t[k], raw.get(t[k])); continue; }
      const key = `${d.id}/${k}#${tag}`;
      if (!this.images.has(key)) this.images.set(key, BlockTint.paint(raw.get(t[k]), cb, over && raw.get(over), color(d.tint.overlay)));
      faces[k] = key;
    }
    return faces;
  }

  add(raw) {
    const def = { numId: this.defs.length, ...raw };
    this.defs.push(def);
    if (!def.display) def.display = Display.normalize(null);   // cadangan (blockstate bawaan tanpa model)
    const r = def.render || RenderTypes.get("solid");
    const opaque = def.properties && def.properties.opaque !== undefined ? def.properties.opaque !== false : r.opaque;   // properties.opaque menimpa jenis render
    this.opaque[def.numId] = opaque ? 1 : 0;
    this.cullSame[def.numId] = r.cull_same ? 1 : 0;       // sisi di antara dua blok sama (kaca) tidak digambar
    def.lodSkip = !opaque && !r.keep_lod;                 // di chunk jauh (low poly) blok non-opaque dilewati, kecuali jenis yang keep_lod (kaca)
    this.byName.set(def.id, def);
    return def;
  }

  textureUrl(path) { return `${ASSET}textures/${path}.png`; }
  get(numId) { return this.defs[numId] || null; }
  // Blok bentuk "model" Blockbench yang digambar renderer model generik: Map numId -> def (modelData siap)
  modelBlocks() {
    const m = new Map();
    this.defs.forEach(d => { if (d && d.modelData && d.render && d.render.generic) m.set(d.numId, d); });
    return m;
  }

  // Jenis entitas blok (mis. "chest") atau null untuk blok kubus biasa
  entityOf(numId) { const d = this.defs[numId]; return d && d.properties.entity ? d.properties.entity : null; }
  idOf(name) { const d = this.byName.get(name); return d ? d.numId : 0; }
  // Blok yang didapat pemain saat blok ini hancur (properties.drops; bawaan: dirinya sendiri).
  // "drops": null (atau "") = tidak menjatuhkan apa pun (mis. bedrock); mengembalikan 0.
  dropOf(numId) {
    const d = this.defs[numId];
    if (!d) return 0;
    const p = d.properties;
    if ("drops" in p && !p.drops) return 0;
    return this.idOf(p.drops) || numId;
  }
}

export const BlockTypes = new BlockTypeRegistry();
