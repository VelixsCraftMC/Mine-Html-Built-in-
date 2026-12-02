import * as L from "./panel-layout.js";
import { assetUrl } from "../../core/assets/asset-path.js";

export const TEX = "assets/gui/container/creative_inventory/";
export const SPR = "assets/gui/sprites/container/";
export const SPR_TAB = SPR + "creative_inventory/";
export const ITEM_DIR = "assets/textures/item/";

const cache = new Map();   // url -> { img, ready, promise }; dipegang selamanya supaya tetap ter-decode di memori

function entry(logical) {
  const url = assetUrl(logical);   // PNG ganda sudah dihapus: banyak jalur logis = satu berkas = satu gambar di memori
  let e = cache.get(url);
  if (e) return e;
  const img = new Image();
  e = { img, ready: false, promise: null };
  e.promise = new Promise(done => {
    const fin = () => { e.ready = !!img.naturalWidth; done(); };
    img.onload = () => (img.decode ? img.decode().then(fin, fin) : fin());
    img.onerror = fin;
  });
  img.src = url;
  cache.set(url, e);
  return e;
}

// Semua gambar yang dipakai layar inventory dimuat + di-decode SEKALI di depan. Tanpa ini, tiap ganti tab gambar latar,
// sprite tab, dan sorotan baru terbaca saat pertama dipakai, sehingga terlihat berkedip.
export const InvAssets = {
  urls(tabs) {
    const u = [`${SPR}slot_highlight_back.png`, `${SPR}slot_highlight_front.png`, `${SPR_TAB}scroller.png`, `${SPR_TAB}scroller_disabled.png`];
    for (let i = 0; i < L.ARMOR.length; i++) u.push(`${SPR}slot/${L.ARMOR[i].icon}.png`);
    for (let i = 0; i < tabs.length; i++) {
      const d = tabs[i];
      u.push(`${TEX}${d.background}.png`);
      u.push(`${SPR_TAB}tab_${d.row}_selected_${d.column + 1}.png`, `${SPR_TAB}tab_${d.row}_unselected_${d.column + 1}.png`);
      if (d.icon && d.icon.item) u.push(`${ITEM_DIR}${d.icon.item}.png`);
    }
    return u;
  },

  load(tabs) {
    return Promise.all(this.urls(tabs).map(url => entry(url).promise));
  },

  // Gambar yang sudah siap (atau null)
  image(url) {
    const e = cache.get(assetUrl(url));
    return e && e.ready ? e.img : null;
  }
};
