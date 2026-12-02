import { findCommand } from "./command-registry.js";

// Sintaks command ala Brigadier (Minecraft Java): pohon node literal/argumen, error dengan posisi, dan penyorot warna.
//
//   literal("set", child..., exec)          kata tetap
//   argument("time", timeArg(), child..., exec)   nilai bertipe (lihat arg-types.js)
//   exec = ({ ctx, chat, values, name, def }) => void; node tanpa exec tidak boleh berakhir di situ (command belum lengkap)
//
// Command memakai pohon lewat def.syntax = [node, ...] (anak dari kata command). Command lama (hanya run/suggest) tetap jalan.

export const MSG_UNKNOWN = "Unknown or incomplete command. See below for error";
export const MSG_INCORRECT = "Incorrect argument for command";
export const MSG_SEPARATOR = "Expected whitespace to end one argument, but found trailing data";
export const ARG_COLORS = Object.freeze(["aqua", "yellow", "green", "light_purple", "gold"]); // warna argumen berurutan di kolom input

// Konteks error seperti Brigadier: sampai 10 huruf sebelum posisi error, lalu penanda
export function contextOf(input, cursor) {
  const c = Math.min(input.length, cursor);
  return (c > 10 ? "..." : "") + input.slice(Math.max(0, c - 10), c) + "<--[HERE]";
}

export class CommandError extends Error {
  // cursor < 0 atau input null = error saat dijalankan (tanpa posisi), mis. "Time marker ... does not exist"
  constructor(message, { cursor = -1, input = null } = {}) {
    super(message);
    this.raw = message;
    this.cursor = cursor;
    this.input = input;
  }

  // Pesan lengkap untuk tooltip: "<pesan> at position N: <konteks>"
  get full() {
    return this.cursor < 0 || this.input == null ? this.raw : `${this.raw} at position ${this.cursor}: ${contextOf(this.input, this.cursor)}`;
  }

  // Baris konteks untuk chat: abu-abu (sebelum posisi), merah (sisa), "<--[HERE]" merah
  contextParts() {
    if (this.cursor < 0 || this.input == null) return null;
    const c = Math.min(this.input.length, this.cursor), parts = [];
    parts.push({ text: (c > 10 ? "..." : "") + this.input.slice(Math.max(0, c - 10), c), color: "gray" });
    if (c < this.input.length) parts.push({ text: this.input.slice(c), color: "red" });
    parts.push({ text: "<--[HERE]", color: "red" });
    return parts;
  }
}

export class Reader {
  constructor(text, cursor = 0) { this.text = text; this.cursor = cursor; }
  get canRead() { return this.cursor < this.text.length; }
  peek() { return this.text[this.cursor]; }
  readWhile(re) {
    const s = this.cursor;
    while (this.cursor < this.text.length && re.test(this.text[this.cursor])) this.cursor++;
    return this.text.slice(s, this.cursor);
  }
  fail(message, cursor = this.cursor) { return new CommandError(message, { cursor, input: this.text }); }
}

function node(kind, name, type, rest) {
  const n = { kind, name, type, children: [], exec: null };
  for (const r of rest) {
    if (typeof r === "function") n.exec = r;
    else if (r) n.children.push(r);
  }
  return n;
}
export const literal = (name, ...rest) => node("literal", name, null, rest);
export const argument = (name, type, ...rest) => node("argument", name, type, rest);

// Pemakaian node-node berikutnya: "<time>" atau "(set|add|query)"
export function usageOf(children) {
  const u = children.map(c => (c.kind === "literal" ? c.name : `<${c.name}>`));
  return u.length > 1 ? `(${u.join("|")})` : u[0] || "";
}

// Urai satu baris (DENGAN "/" di depan; posisi error dihitung dari awal teks, jadi "/time add " = posisi 10).
// Hasil: { text, def, ok, error, exec, values, spans, pending, legacy }
//   spans   = [{ start, end, color }] untuk penyorot kolom input (command putih, argumen berwarna, bagian salah merah)
//   pending = anak node yang diharapkan berikutnya bila teks berakhir tepat di tempat argumen baru akan diketik
export function parseLine(text) {
  const res = { text, def: null, ok: false, error: null, exec: null, values: {}, spans: [], pending: null, legacy: false };
  if (text[0] !== "/") return res;
  const r = new Reader(text, 1);
  const name = r.readWhile(/\S/);
  const def = findCommand(name);
  if (!def) {
    res.error = new CommandError(MSG_UNKNOWN, { cursor: 1, input: text });
    res.spans.push({ start: 1, end: text.length, color: "red" });
    return res;
  }
  res.def = def;
  res.spans.push({ start: 0, end: r.cursor, color: "white" });
  if (!Array.isArray(def.syntax)) { res.legacy = true; res.ok = true; return res; }

  let children = def.syntax, exec = typeof def.exec === "function" ? def.exec : null, argIdx = 0, consumed = true;
  const bad = err => { // bagian dari posisi error sampai akhir jadi merah
    res.error = err;
    if (err.cursor < text.length) res.spans.push({ start: err.cursor, end: text.length, color: "red" });
    return res;
  };
  for (;;) {
    if (!r.canRead) {
      res.exec = exec;
      if (exec) res.ok = true;
      else res.error = new CommandError(MSG_UNKNOWN, { cursor: r.cursor, input: text });
      return res;
    }
    if (r.peek() !== " ") return bad(r.fail(MSG_SEPARATOR));
    r.cursor++;
    const start = r.cursor, errs = [];
    let hit = null;
    for (const ch of children) {
      r.cursor = start;
      try {
        let value;
        if (ch.kind === "literal") {
          if (r.readWhile(/\S/) !== ch.name) throw r.fail("Expected literal " + ch.name, start);
        } else {
          value = ch.type.parse(r);
        }
        hit = { ch, value, end: r.cursor };
        break;
      } catch (err) {
        if (!(err instanceof CommandError)) throw err;
        errs.push(err);
      }
    }
    if (!hit) {
      r.cursor = start;
      if (start === text.length) res.pending = children;
      return bad(errs.length === 1 ? errs[0] : new CommandError(consumed ? MSG_INCORRECT : MSG_UNKNOWN, { cursor: start, input: text }));
    }
    const { ch } = hit;
    res.spans.push({ start, end: hit.end, color: ch.kind === "literal" ? "white" : ARG_COLORS[argIdx++ % ARG_COLORS.length] });
    if (ch.kind === "argument") res.values[ch.name] = hit.value;
    children = ch.children;
    exec = ch.exec;
    r.cursor = hit.end;
  }
}
