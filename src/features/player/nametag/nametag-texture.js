import { TextureLoader } from "../../../shaders/RenderVulkan/texture-loader.js";
import { drawSegs, textWidth } from "../../chat/pixel-text.js";

const SCALE = 4;      // pembesaran tiap piksel GUI di tekstur (kelipatan bulat, tepi huruf tetap tajam)
const HEIGHT_GUI = 10; // tinggi label (px GUI)
const PAD_GUI = 3;     // ruang kiri/kanan teks (px GUI)

// Satu canvas + satu tekstur GPU dipakai ulang untuk setiap pergantian nama (tanpa leak)
export class NametagTexture {
  constructor(gl) {
    this.gl = gl;
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.glyphs = document.createElement("canvas"); // teks 1 piksel = 1 px GUI, diperbesar ke this.canvas tanpa penghalusan
    this.texture = null;
    this.aspect = 1; // lebar / tinggi
    this.text = null;
  }

  setText(text) {
    if (!this.gl || text === this.text) return;
    this.text = text;
    const c = this.canvas, ctx = this.ctx, tw = textWidth(text) + 1; // +1 kolom bayangan
    drawSegs(this.glyphs, [{ text, color: "white" }], tw, HEIGHT_GUI);
    c.width = (tw + PAD_GUI * 2) * SCALE; // ukuran berubah = state canvas reset
    c.height = HEIGHT_GUI * SCALE;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.glyphs, PAD_GUI * SCALE, 0, tw * SCALE, HEIGHT_GUI * SCALE);
    this.aspect = c.width / c.height;
    this.texture = TextureLoader.fromCanvas(this.gl, c, this.texture);
  }

  dispose() {
    TextureLoader.dispose(this.gl, this.texture);
    this.texture = null;
    this.canvas.width = this.canvas.height = 0; // lepas memori bitmap
    this.glyphs.width = this.glyphs.height = 0;
    this.canvas = this.ctx = this.glyphs = this.gl = null;
  }
}
