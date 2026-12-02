import { textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { ScreenRegistry } from "../../core/screen/screen-registry.js";
import { MenuButton } from "../pause/menu-button.js";
import { drawIcon } from "./mod-icon.js";
import { badgesOf, drawBadge, badgeWidth } from "./mod-badge.js";
import { fit, put } from "./mod-text.js";
import { BUTTON_LINKS } from "./mod-detail.js";
import { ModMenuConfig as C } from "./mods-config.js";
import { DETAIL_ICON_Y, BUTTONS_Y, PANEL_TOP, PANEL_TOP_BARE, MANAGE_H } from "./mods-layout.js";

const GRAY = "#7e7e7e", NAME_X = 36, HEAD_H = 34;
const LINK_LABEL = { website: "Website", issues: "Issues" };

// "v1.2.3" seperti Mod Menu; mod dasar (badge minecraft) tampil apa adanya
function versionText(def) {
  return def.badges.includes("minecraft") || /^v/i.test(def.version) ? def.version : "v" + def.version;
}

// Tooltip "Mod ID: x" gaya Minecraft (latar ungu gelap, bingkai ungu)
function tooltipCanvas(text) {
  const tw = textWidth(text), w = tw + 8, h = 16, cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.fillStyle = "#5000ff"; g.fillRect(1, 0, w - 2, h); g.fillRect(0, 1, w, h - 2);
  g.fillStyle = "#28007f"; g.fillRect(1, h - 1, w - 2, 1); g.fillRect(w - 1, 1, 1, h - 2);
  g.fillStyle = "#100010"; g.fillRect(1, 1, w - 2, h - 2);
  put(g, text, "#ffffff", 4, 3);
  return cv;
}

// Header panel kanan untuk mod terpilih: ikon 32 px, nama + lencana, versi, "By ...", tombol gear (Configure) di kanan-atas, dan
// tombol Website/Issues di bawahnya. Mengembalikan { panelTop, dispose }: panelTop = y awal panel deskripsi (px GUI).
// pane = { x, w }; g = { k, ox0, oy0 }. Mengetuk/menyorot nama menampilkan tooltip "Mod ID".
// manage = { toggle(def), remove(def) } (mod bukan bawaan): baris tombol Disable/Enable dan Delete (ketuk dua kali dalam 3 detik).
export function buildHeader(stage, ctx, g, pane, def, goto, manage) {
  const { k, ox0, oy0 } = g, els = [], buttons = [];
  const cfg = def.configScreen && ScreenRegistry.has(def.configScreen) && !C.get("hideConfigButtons");
  const cv = document.createElement("canvas"), c = cv.getContext("2d");
  cv.width = pane.w; cv.height = HEAD_H;
  c.imageSmoothingEnabled = false;
  drawIcon(c, def, 0, 1, 32, () => { if (cv.isConnected) drawIcon(c, def, 0, 1, 32); });
  const badges = C.get("hideBadges") ? [] : badgesOf(def), bw = badges.reduce((n, b) => n + badgeWidth(b.label) + 3, 0);
  const name = fit(def.name, Math.max(20, pane.w - NAME_X - (cfg ? 26 : 2) - bw)), nw = textWidth(name);
  put(c, name, "#ffffff", NAME_X, 1);
  let bx = NAME_X + nw + 3;
  for (const b of badges) bx += drawBadge(c, bx, 0, b) + 3;
  put(c, fit(versionText(def), pane.w - NAME_X), GRAY, NAME_X, 12);
  if (def.authors.length) put(c, fit(`By ${def.authors.join(", ")}`, pane.w - NAME_X), GRAY, NAME_X, 22);
  cv.style.cssText = `position:absolute;display:block;${PIXELATED}left:${ox0 + pane.x * k}px;top:${oy0 + (DETAIL_ICON_Y - 1) * k}px;width:${pane.w * k}px;height:${HEAD_H * k}px;touch-action:manipulation;`;
  stage.appendChild(cv);
  els.push(cv);

  // Tooltip Mod ID: mouse menyorot nama, jari mengetuk nama (hilang sendiri)
  let tip = null, timer = 0;
  const hideTip = () => { if (tip && tip.parentNode) tip.parentNode.removeChild(tip); tip = null; clearTimeout(timer); };
  const showTip = () => {
    if (tip) return;
    tip = tooltipCanvas(`Mod ID: ${def.id}`);
    tip.style.cssText = `position:absolute;display:block;pointer-events:none;${PIXELATED}left:${ox0 + (pane.x + NAME_X) * k}px;top:${oy0 + (DETAIL_ICON_Y + 12) * k}px;width:${tip.width * k}px;height:${tip.height * k}px;`;
    stage.appendChild(tip);
  };
  const overName = e => {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, x = (e.clientX - r.left) * dpr / k, y = (e.clientY - r.top) * dpr / k;
    return x >= NAME_X && x <= NAME_X + nw && y >= 0 && y <= 11;
  };
  cv.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; if (overName(e)) showTip(); else hideTip(); });
  cv.addEventListener("pointerleave", hideTip);
  cv.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" || !overName(e)) return;
    if (tip) hideTip(); else { showTip(); timer = setTimeout(hideTip, 2500); }
  });

  if (cfg) {
    const b = new MenuButton(stage, { id: "cfg", x: pane.x + pane.w - 24, y: DETAIL_ICON_Y, w: 20, icon: "modmenu/configure" }, true, () => ctx.screens.replace(def.configScreen));
    b.place(ox0, oy0, k);
    buttons.push(b);
  }
  const keys = C.get("hideModLinks") ? [] : BUTTON_LINKS.filter(key => def.links[key]);
  keys.forEach((key, i) => {
    const w = Math.floor((pane.w - 4 * (keys.length - 1)) / keys.length), x = pane.x + i * (w + 4);
    const b = new MenuButton(stage, { id: "ln" + i, x, y: BUTTONS_Y, w, label: LINK_LABEL[key] }, true, () => goto(def.links[key]));
    b.place(ox0, oy0, k);
    buttons.push(b);
  });

  let panelTop = keys.length ? PANEL_TOP : PANEL_TOP_BARE, armTimer = 0;
  if (manage && !def.builtin) {
    const y = keys.length ? BUTTONS_Y + 24 : BUTTONS_Y, w = Math.floor((pane.w - 4) / 2);
    const toggle = new MenuButton(stage, { id: "mg0", x: pane.x, y, w, label: def.state === "disabled" ? "Enable" : "Disable" }, true, () => manage.toggle(def));
    let armed = 0;
    const del = new MenuButton(stage, { id: "mg1", x: pane.x + w + 4, y, w, label: "Delete" }, true, () => {
      if (armed > performance.now()) { clearTimeout(armTimer); manage.remove(def); return; }
      armed = performance.now() + 3000;
      del.setLabel("Tap again");
      armTimer = setTimeout(() => del.setLabel("Delete"), 3000);
    });
    for (const b of [toggle, del]) { b.place(ox0, oy0, k); buttons.push(b); }
    panelTop += MANAGE_H;
  }

  return {
    panelTop,
    dispose() {
      clearTimeout(armTimer);
      hideTip();
      for (const b of buttons) b.dispose();
      for (const el of els) if (el.parentNode) el.parentNode.removeChild(el);
    }
  };
}

