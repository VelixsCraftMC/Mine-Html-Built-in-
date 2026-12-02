import { MAX_MESSAGES, COMPACT_LOOKBACK } from "./chat-config.js";

const pad2 = n => String(n).padStart(2, "0");
const clean = s => String(s).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "");

// Riwayat chat. Pesan = { id, parts:[{text,color}], key, count, born, stamp, suggest }.
// suggest (opsional) = teks yang dimasukkan ke kolom chat saat pesan diklik/diketuk (seperti ClickEvent suggest_command Java).
// version naik tiap perubahan agar tampilan tahu kapan harus menyusun ulang baris.
export class ChatLog {
  constructor(chatOptions, playerName) {
    this.opt = chatOptions;
    this.name = playerName;
    this.messages = [];
    this.version = 0;
    this.nextId = 1;
  }

  // parts: string atau [{ text, color }]. Mengembalikan pesan yang tampil.
  add(parts, now = performance.now(), suggest = null) {
    const list = typeof parts === "string" ? [{ text: parts, color: "white" }] : parts;
    const norm = list.map(p => ({ text: clean(p.text), color: p.color || "white" }));
    const key = norm.map(p => p.color + "\u0001" + p.text).join("\u0002") + (suggest ? "\u0003" + suggest : "");
    let count = 1;
    if (this.opt.compact) { // Compact Chat: pesan kembar digabung jadi "pesan (N)" dan naik ke bawah
      const lo = Math.max(0, this.messages.length - COMPACT_LOOKBACK);
      for (let i = this.messages.length - 1; i >= lo; i--) {
        if (this.messages[i].key !== key) continue;
        count = this.messages[i].count + 1;
        this.messages.splice(i, 1);
        break;
      }
    }
    const d = new Date();
    const msg = { id: this.nextId++, parts: norm, key, count, born: now, suggest, stamp: pad2(d.getHours()) + ":" + pad2(d.getMinutes()) };
    this.messages.push(msg);
    if (this.messages.length > MAX_MESSAGES) this.messages.shift();
    this.version++;
    return msg;
  }

  // Pesan pemain: <Nama> teks
  player(text, name = this.name) {
    return this.add([{ text: `<${name}> `, color: "white" }, { text, color: "white" }]);
  }

  system(text, color = "yellow") {
    return this.add([{ text, color }]);
  }

  clear() {
    this.messages.length = 0;
    this.version++;
  }

  // Bagian yang digambar untuk satu pesan: [jam] + isi + (jumlah)
  displayParts(msg) {
    const out = [];
    if (this.opt.timestamps) out.push({ text: `[${msg.stamp}] `, color: "white" });
    for (let i = 0; i < msg.parts.length; i++) out.push(msg.parts[i]);
    if (msg.count > 1) out.push({ text: ` (${msg.count})`, color: "gray" });
    return out;
  }
}
