import "./features/geo-item/geo-item.js";   // pembangun model item dari geo Bedrock (properties.entity = "geo_item")
import "./screens/index.js";       // mendaftarkan screen + tombol HUD bawaan
import "./command/index.js";       // mendaftarkan command chat bawaan
import "./world/layers/index.js";  // mendaftarkan layer dunia bawaan
import { MineHTMLApp } from "./app/app.js";

window.addEventListener("DOMContentLoaded", () => {
  new MineHTMLApp().init().catch(err => console.error("[MineHTML Init Error]", err));
});
