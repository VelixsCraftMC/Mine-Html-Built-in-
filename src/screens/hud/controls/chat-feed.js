import { Viewport } from "../../../core/platform/viewport.js";
import { guiScale } from "../../../features/chat/chat-config.js";
import { ChatView } from "../../chat/chat-view.js";

const GAP_GUI = 4; // jarak kotak chat ke atas hotbar (px GUI)
const SURVIVAL_RAISE_GUI = 14; // Survival: kotak chat naik di atas bar hati/lapar (posisi chat Minecraft Java tetap di atas bar)

// Riwayat chat di HUD (hanya tampilan, tidak menangkap sentuhan): pesan baru muncul lalu memudar.
// Letak: tepat di atas hotbar, dari tepi kiri sampai tepi kanan layar (sama dengan riwayat di screen chat).
// Saat screen chat terbuka, riwayat HUD disembunyikan karena screen chat menampilkan riwayat penuhnya.
// Papan ketik komputer (T, "/", Enter membuka chat) ditangani DesktopInput.
class ChatFeed {
  constructor(parent, ctx) {
    this.ctx = ctx;
    this.view = new ChatView(parent, ctx, false);
    this.top = null; // posisi atas hotbar (CSS px) saat terakhir ditata
    this.raised = false; // sedang dinaikkan karena Survival
  }

  hotbar() {
    const hud = this.ctx && this.ctx.screens ? this.ctx.screens.get("hud") : null;
    return hud ? hud.getControl("hotbar") : null;
  }

  // Dasar kotak chat = atas hotbar + GAP_GUI
  layout() {
    const w = Viewport.width(), h = Viewport.height(), dpr = window.devicePixelRatio || 1;
    const hb = this.hotbar();
    this.top = hb && typeof hb.topCss === "number" ? hb.topCss : h;
    this.raised = !!this.ctx.player.survival;
    const k = guiScale(w, h, dpr, this.ctx.options.chat.scale, this.ctx.options.guiScale);
    const raise = this.raised && hb && hb.scaleCss ? SURVIVAL_RAISE_GUI * hb.scaleCss : 0; // CSS px: bar mengikuti skala hotbar
    this.view.layout(w, h, Math.max(0, h - this.top) + GAP_GUI * k / dpr + raise);
  }

  sync(ctx) {
    const hb = this.hotbar();
    if ((hb && typeof hb.topCss === "number" && hb.topCss !== this.top) || !!ctx.player.survival !== this.raised) this.layout(); // hotbar bergeser / mode berganti
    this.view.el.style.visibility = (ctx.screens.has("chat") || ctx.screens.has("sleep")) ? "hidden" : "inherit";
    this.view.tick(performance.now());
  }

  dispose() {
    this.view.dispose();
    this.view = null;
    this.ctx = null;
  }
}

export default {
  id: "chat-feed",
  type: "custom",
  anchor: "top-left",
  size: 1,
  create: (parent, ctx) => new ChatFeed(parent, ctx)
};
