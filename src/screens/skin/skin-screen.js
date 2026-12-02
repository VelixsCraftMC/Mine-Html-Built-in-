import { Screen } from "../../core/screen/screen.js";
import { guiScale } from "../../core/platform/gui-scale.js";
import { drawSegs, textWidth, PIXELATED } from "../../features/chat/pixel-text.js";
import { MenuButton } from "../pause/menu-button.js";
import { readImageFile, normalizeSkin, normalizeCape } from "../../features/skin/skin-image.js";
import { NAME_MAX } from "../../features/skin/skin-profile.js";
import { SkinPreview } from "../../features/skin/skin-preview.js";
import { TextField } from "./text-field.js";
import * as L from "./skin-layout.js";
import { assetUrl } from "../../core/assets/asset-path.js";

const BG = "assets/gui/";
const tile = (name, px) => `background:url(${assetUrl(BG + name + ".png")}) 0 0/${px}px ${px}px;${PIXELATED}`;
const LIST_Z = 0, CHROME_Z = 2, TOP_Z = 3;   // header/footer/pemisah di atas daftar; teks, kolom, dan tombol di atasnya
const STATUS_MS = 4000;                      // lama pesan status tampil
const OK_COLOR = "#55ff55";
const ERR_COLOR = "#ff5555";

// Dressing Room, tampilan sama dengan layar Debug Options: latar menu dunia di header/footer, daftar di tengah, pemisah 2 px.
// Dibuka dari menu jeda dengan screens.replace("skin") (menu jeda diganti, bukan ditumpuk) dan kembali dengan replace("pause").
// Isinya: pratinjau 3D yang bisa diputar, nama karakter, tipe lengan (wide/slim), upload skin, dan upload/lepas jubah.
// Semua perubahan langsung berlaku di dunia lewat SkinProfile (ctx.profile) dan tersimpan.
export class SkinScreen extends Screen {
  constructor(ctx) {
    super(ctx);
    this.profile = ctx.profile;
    this.root.style.pointerEvents = "auto";   // modal: menelan semua sentuhan agar tidak tembus ke dunia/HUD
    this.root.style.touchAction = "none";
    this.onTouchMove = e => { if (!(e.target && e.target.tagName === "INPUT")) e.preventDefault(); };
    this.onMenu = e => e.preventDefault();
    this.root.addEventListener("touchmove", this.onTouchMove, { passive: false });
    this.root.addEventListener("contextmenu", this.onMenu);

    const stage = this.stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;";
    this.root.appendChild(stage);
    const mk = z => { const d = document.createElement("div"); d.style.cssText = `position:absolute;left:0;pointer-events:none;z-index:${z};`; stage.appendChild(d); return d; };
    this.listBg = mk(LIST_Z); this.head = mk(CHROME_Z); this.foot = mk(CHROME_Z); this.sepTop = mk(CHROME_Z); this.sepBottom = mk(CHROME_Z);

    this.title = this.line(L.TITLE, "white");
    this.status = this.line("", OK_COLOR);
    this.statusLeft = 0;
    this.preview = new SkinPreview(stage, this.profile);
    this.fieldItem = { x: 0, y: L.FIELD.y, w: L.FIELD.w, h: L.FIELD.h };
    this.field = new TextField(stage, this.fieldItem, { maxLength: NAME_MAX, placeholder: "Player Name", onInput: v => this.profile.setName(v) });
    this.field.el.style.zIndex = String(TOP_Z);
    this.field.setValue(this.profile.name);

    const acts = {
      wide: () => this.profile.setSlim(false),
      slim: () => this.profile.setSlim(true),
      skin: () => this.pick("skin"),
      skin_reset: () => { this.profile.setSkin(null); this.say("Default skin restored", OK_COLOR); },
      cape: () => this.pick("cape"),
      cape_toggle: () => this.toggleCape(),
      done: () => ctx.screens.replace("pause")
    };
    this.buttons = {};
    const items = L.ITEMS.concat([{ id: "done", x: 0, y: 0, w: L.DONE.w, label: "Done" }]);
    for (let i = 0; i < items.length; i++) {
      const item = items[i], b = new MenuButton(stage, item, true, () => { this.field.blur(); acts[item.id](); });
      b.el.style.zIndex = String(TOP_Z);
      this.buttons[item.id] = b;
    }

    // Pemilih berkas bawaan peramban (PNG)
    const file = this.file = document.createElement("input");
    file.type = "file";
    file.accept = "image/png";
    file.style.cssText = "position:absolute;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    this.root.appendChild(file);
    this.pending = null;
    this.onFile = () => this.loadFile();
    file.addEventListener("change", this.onFile);

    this.unsub = this.profile.onChange(() => { this.preview.mark(); this.sync(); });
    this.sync();
  }

  // Satu baris teks pixel-art: { cv, w, text, color }
  line(text, color) {
    const o = { cv: document.createElement("canvas"), w: 0, text: "", color };
    o.cv.style.cssText = `position:absolute;display:block;z-index:${TOP_Z};pointer-events:none;${PIXELATED}`;
    this.stage.appendChild(o.cv);
    this.setLine(o, text, color);
    return o;
  }

  setLine(o, text, color) {
    o.text = text; o.color = color || o.color;
    o.w = textWidth(text);
    drawSegs(o.cv, [{ text, color: o.color }], o.w + 1, 10);
  }

  placeLine(o, x, y, k) {
    const s = o.cv.style;
    s.left = x + "px"; s.top = y + "px";
    s.width = ((o.w + 1) * k) + "px"; s.height = (10 * k) + "px";
  }

  say(text, color) {
    this.setLine(this.status, text, color);
    this.statusLeft = STATUS_MS;
    this.layoutStatus();
  }

  pick(kind) {
    this.pending = kind;
    this.file.value = "";   // pilih berkas yang sama dua kali tetap memicu "change"
    this.file.click();
  }

  loadFile() {
    const kind = this.pending, f = this.file && this.file.files && this.file.files[0];
    this.pending = null;
    if (!f || !kind) return;
    readImageFile(f).then(img => {
      if (!this.profile) return;   // screen sudah ditutup
      if (kind === "skin") { this.profile.setSkin(normalizeSkin(img)); this.say("Skin updated", OK_COLOR); }
      else { this.profile.setCape(normalizeCape(img)); this.say("Cape updated", OK_COLOR); }
    }).catch(err => { if (this.profile) this.say(err.message || "Could not load image", ERR_COLOR); });
  }

  toggleCape() {
    const p = this.profile;
    if (p.capeOn) p.setCapeMode("none");
    else p.setCapeMode(p.capeCanvas ? "custom" : "default");
  }

  // Menyelaraskan tombol dengan profil: tipe lengan terpilih, reset aktif bila ada skin unggahan, label jubah
  sync() {
    const p = this.profile, b = this.buttons;
    b.wide.setSelected(!p.slim);
    b.slim.setSelected(p.slim);
    b.skin_reset.setEnabled(!!p.skinCanvas);
    b.cape_toggle.setLabel(p.capeOn ? "Remove Cape" : "Restore Cape");
    b.cape_toggle.setEnabled(p.capeOn || !!p.capeCanvas || !!p.options.capePath);
    if (document.activeElement !== this.field.input) this.field.setValue(p.name);
  }

  update(dtMs) {
    this.field.mirror(performance.now());
    this.preview.update();
    if (this.statusLeft > 0) {
      this.statusLeft -= dtMs;
      if (this.statusLeft <= 0) { this.setLine(this.status, "", OK_COLOR); this.layoutStatus(); }
    }
  }

  layoutStatus() {
    const g = this.g;
    if (!g) return;
    const S = L.STATUS;
    this.placeLine(this.status, g.bx + (S.x + Math.floor((S.w - this.status.w) / 2)) * g.k, g.by + S.y * g.k, g.k);
  }

  onResize(w, h) {
    const dpr = window.devicePixelRatio || 1, W = Math.round(w * dpr), H = Math.round(h * dpr);
    let k = guiScale(w, h, dpr, this.ctx.options.guiScale);
    while (k > 1 && (L.BLOCK_W * k > W || L.MIN_H * k > H)) k--;   // pastikan seluruh isi muat di layar
    const gw = Math.floor(W / k), gh = Math.floor(H / k);
    const ox0 = Math.floor((W - gw * k) / 2), oy0 = Math.floor((H - gh * k) / 2);
    const mid = gh - L.HEAD_H - L.FOOT_H;
    const bx = ox0 + Math.floor((gw - L.BLOCK_W) / 2) * k;                       // blok pratinjau + tombol, dipusatkan di daftar
    const by = oy0 + (L.HEAD_H + Math.max(0, Math.floor((mid - L.BLOCK_H) / 2))) * k;
    this.g = { k, W, H, gw, gh, ox0, oy0, bx, by };
    this.stage.style.transform = `scale(${1 / dpr})`;

    const hd = L.headerLayout(gw);
    this.placeLine(this.title, ox0 + hd.titleX * k, oy0 + hd.titleY * k, k);
    this.fieldItem.x = hd.fieldX;
    this.field.place(ox0, oy0, k);
    const pv = L.PREVIEW;
    this.preview.place(bx + pv.x * k, by + pv.y * k, pv.w * k, pv.h * k, k);
    for (let i = 0; i < L.ITEMS.length; i++) this.buttons[L.ITEMS[i].id].place(bx, by, k);
    const done = this.buttons.done;
    done.item = Object.assign({}, done.item, { x: Math.floor((gw - L.DONE.w) / 2), y: gh - 27 });
    done.place(ox0, oy0, k);
    this.layoutStatus();

    // latar seperti Debug Options: header/footer = tekstur menu dunia, tengah = tekstur daftar, pemisah 2 px di batas
    const top = L.HEAD_H, bottom = gh - L.FOOT_H, area = (el, y0, y1, bg) => {
      el.style.cssText = `position:absolute;left:0;pointer-events:none;z-index:${el === this.listBg ? LIST_Z : CHROME_Z};` +
        `top:${y0}px;width:${W}px;height:${y1 - y0}px;${bg}`;
    };
    area(this.head, 0, oy0 + top * k, tile("inworld_menu_background", 16 * k));
    area(this.foot, oy0 + bottom * k, H, tile("inworld_menu_background", 16 * k));
    area(this.listBg, oy0 + top * k, oy0 + bottom * k, tile("inworld_menu_list_background", 16 * k));
    area(this.sepTop, oy0 + top * k, oy0 + (top + 2) * k, `${tile("inworld_header_separator", 0)};background-size:${32 * k}px ${2 * k}px;background-repeat:repeat-x;`);
    area(this.sepBottom, oy0 + (bottom - 2) * k, oy0 + bottom * k, `${tile("inworld_footer_separator", 0)};background-size:${32 * k}px ${2 * k}px;background-repeat:repeat-x;`);
  }

  dispose() {
    if (this.unsub) this.unsub();
    this.root.removeEventListener("touchmove", this.onTouchMove);
    this.root.removeEventListener("contextmenu", this.onMenu);
    this.file.removeEventListener("change", this.onFile);
    this.field.dispose();
    this.preview.dispose();
    for (const id of Object.keys(this.buttons)) this.buttons[id].dispose();
    this.buttons = {};
    this.profile = this.title = this.status = this.stage = this.file = this.g = null;
    super.dispose();
  }
}
