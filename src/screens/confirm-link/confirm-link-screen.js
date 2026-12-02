import { UiScreen, text, button, space } from "../../ui/ui-kit.js";
import { openLink, copyLink } from "./link-actions.js";

// Konfirmasi tautan (template UiScreen): pesan + alamat, tombol Open Link / Copy Link / Cancel. Dibuka dengan
// screens.replace("confirm-link", { url, back? }); semua tombol (juga Esc) kembali ke params.back || "pause" (screen.backId, lihat ScreenManager.back).
export class ConfirmLinkScreen extends UiScreen {
  constructor(ctx, params) {
    super(ctx, { title: "Open Link", footer: "none" });
    const url = (params && params.url) || "";
    this.backId = (params && params.back) || "pause";
    const back = () => ctx.screens.back();
    const go = fn => () => { fn(url); back(); };
    this.setBody([
      text("Do you want to open this link or copy it to your clipboard?", { before: 16 }),
      text(url, { color: "aqua", before: 6 }),
      space(10),
      button({ label: "Open Link", onClick: go(openLink) }),
      button({ label: "Copy Link", onClick: go(copyLink) }),
      button({ label: "Cancel", onClick: back })
    ]);
  }
}
