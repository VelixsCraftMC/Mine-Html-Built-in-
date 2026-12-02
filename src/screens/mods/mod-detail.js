import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { formatText } from "../../features/placeholders/format-text.js";
import { wrapSegs } from "../../features/placeholders/wrap-segs.js";
import { linkCanvas } from "./mod-text.js";
import { ModMenuConfig as C } from "./mods-config.js";

// Isi panel deskripsi (gulir) di kanan: deskripsi, "Links:", "License:", "Credits:" persis seperti Mod Menu. Ukuran dalam px GUI:
// teks mulai x = 7, baris 10 px, bagian dipisah satu baris kosong, isi bagian menjorok 8 px (nama kredit 16 px). Tautan berwarna biru + garis bawah.
export const TEXT_X = 7, LINE_H = 10, TOP_PAD = 3;
const GRAY = "#a8a8a8", LINK = "#475ffa";
const LABELS = {
  sources: "Source", source: "Source", website: "Website", issues: "Issues", discord: "Discord", donate: "Donate", modrinth: "Modrinth",
  curseforge: "CurseForge", github_releases: "GitHub Releases", github_sponsors: "GitHub Sponsors", wiki: "Wiki", youtube: "YouTube",
  twitter: "Twitter", mastodon: "Mastodon", reddit: "Reddit", twitch: "Twitch", patreon: "Patreon", paypal: "PayPal", kofi: "Ko-fi",
  liberapay: "Liberapay", crowdin: "Crowdin", flattr: "Flattr", coindrop: "Coindrop", buymeacoffee: "Buy Me a Coffee", opencollective: "Open Collective"
};
const label = key => LABELS[key] || key.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());

// Kunci tautan yang menjadi tombol di bawah header (bukan daftar "Links:")
export const BUTTON_LINKS = ["website", "issues"];

// Bagian-bagian isi untuk satu mod: [{ kind: "text", segs } | { kind: "link", text, url } | { kind: "gap" }], diurut dari atas.
export function detailItems(def, ctx) {
  const out = [], gap = () => { if (out.length) out.push({ kind: "gap" }); };
  const plain = (text, x = 0) => out.push({ kind: "text", segs: [{ text, color: GRAY }], x });
  if (def.description) out.push({ kind: "text", segs: formatText(def.description, ctx).map(s => (s.color === "white" ? { text: s.text, color: GRAY } : s)), x: 0 });
  if (def.state === "error") { gap(); out.push({ kind: "text", segs: [{ text: `Failed to load: ${def.error}`, color: "#ff5555" }], x: 0 }); }
  const links = Object.keys(def.links).filter(k => !BUTTON_LINKS.includes(k));
  if (links.length && !C.get("hideModLinks")) {
    gap(); plain("Links:");
    for (const k of links) out.push({ kind: "link", text: label(k), url: def.links[k], x: 8 });
  }
  if (def.license && !C.get("hideModLicense")) { gap(); plain("License:"); plain(def.license, 8); }
  const credits = Object.keys(def.credits).length ? def.credits : (def.authors.length ? { Authors: def.authors } : {});
  if (Object.keys(credits).length && !C.get("hideModCredits")) {
    gap(); plain("Credits:");
    for (const role of Object.keys(credits)) { plain(`${role}:`, 8); for (const n of credits[role]) plain(n, 16); }
  }
  return out;
}

// Susun ke box.inner. w = lebar panel (px GUI), k = px perangkat per px GUI. Mengembalikan { hits: [{ x0, y0, x1, y1, url }] } (px perangkat, koordinat isi).
export function buildDetail(box, def, ctx, w, k) {
  box.clear();
  const hits = [];
  if (!def) { box.setContent(0); return { hits }; }
  const maxW = Math.max(30, w - TEXT_X - 12);
  let y = TOP_PAD;
  const place = (cv, x, yy, cw, ch) => {
    cv.style.cssText = `position:absolute;display:block;pointer-events:none;${PIXELATED}left:${x * k}px;top:${yy * k}px;width:${cw * k}px;height:${ch * k}px;`;
    box.inner.appendChild(cv);
  };
  for (const it of detailItems(def, ctx)) {
    if (it.kind === "gap") { y += LINE_H; continue; }
    if (it.kind === "link") {
      const cv = linkCanvas(it.text, LINK), x = TEXT_X + it.x;
      place(cv, x, y, cv.width, cv.height);
      hits.push({ x0: x * k, y0: y * k, x1: (x + textWidth(it.text)) * k, y1: (y + LINE_H) * k, url: it.url });
      y += LINE_H;
      continue;
    }
    const lines = wrapSegs(it.segs, maxW - it.x);
    for (const l of lines) {
      const tw = l.reduce((n, s) => n + textWidth(s.text), 0), cv = drawSegs(document.createElement("canvas"), l, tw + 1, 10);
      place(cv, TEXT_X + it.x, y, tw + 1, 10);
      y += LINE_H;
    }
  }
  box.setContent((y + TOP_PAD) * k);
  return { hits };
}
