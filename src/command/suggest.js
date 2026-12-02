import { CommandRegistry, findCommand } from "./command-registry.js";
import { parseLine, usageOf } from "./syntax.js";

// Saran penyelesaian untuk teks kolom chat (tanpa DOM). text = isi kolom sampai kursor.
// Mengembalikan { start, list }: start = indeks awal kata yang diganti, list = saran terurut abjad.
//   "/ti"        -> nama command           "/time "     -> anak node berikutnya (syntax) atau command.suggest() (cara lama)
export function suggestFor(ctx, text) {
  const none = { start: text.length, list: [] };
  if (text[0] !== "/") return none;
  const sp = text.search(/\s/);
  if (sp < 0) {
    const names = [];
    for (const c of CommandRegistry.list()) names.push(c.id, ...(c.aliases || []));
    return finish(1, text.slice(1), names, false);
  }
  const def = findCommand(text.slice(1, sp));
  if (!def) return none;

  if (Array.isArray(def.syntax)) {
    const cut = text.lastIndexOf(" ") + 1, current = text.slice(cut);
    const res = parseLine(text.slice(0, cut));
    if (!res.pending) return none;
    const names = [];
    for (const ch of res.pending) {
      try {
        if (ch.kind === "literal") { if (ch.name.startsWith(current)) names.push(ch.name); }
        else if (ch.type.suggest) names.push(...ch.type.suggest({ ctx, current, values: res.values }));
      } catch (err) { console.error("[Command] suggest gagal:", err); }
    }
    return finish(cut, current, names, true);
  }

  if (typeof def.suggest !== "function") return none;
  const toks = text.slice(sp).replace(/^\s+/, "").split(/\s+/);
  const current = toks.pop();
  let all = [];
  try { all = def.suggest({ ctx, tokens: toks, current }) || []; } catch (err) { console.error("[Command] suggest gagal:", err); }
  return finish(text.length - current.length, current, all, false);
}

// Terapkan saran terpilih (Tab di desktop, ketuk di Android): ganti kata dari start sampai kursor dengan item, lalu beri TEPAT satu
// spasi sesudahnya ("/gamemode " / "/gamemode creative ") supaya argumen berikutnya langsung disarankan. Bila di kanan kursor sudah ada
// spasi, kursor cukup melompat melewatinya (tidak jadi dua spasi). Mengembalikan { value, pos }.
export function applyCompletion(value, cursor, start, item, maxLength = Infinity) {
  const tail = value.slice(cursor), gap = tail[0] === " " ? "" : " ";
  const out = (value.slice(0, start) + item + gap + tail).slice(0, maxLength);
  const pos = Math.min(out.length, start + item.length + 1);
  return { value: out, pos };
}

// Saring yang diawali kata yang diketik (kecuali sudah disaring tipe argumen); satu-satunya saran yang sudah sama persis tidak perlu ditampilkan
function finish(start, current, names, filtered) {
  const low = current.toLowerCase();
  const list = [...new Set(names)].filter(n => filtered || n.toLowerCase().startsWith(low)).sort();
  return { start, list: list.length === 1 && list[0] === current ? [] : list };
}

// Penyorot + tooltip kolom input (seluruh teks). hasList = daftar saran sedang tampil (tooltip mengalah).
// Mengembalikan { segs: [{ text, color }], tip: { text, at } | null }
//   tip error  = ada teks tersisa setelah posisi error       tip pemakaian = teks berhenti di tempat argumen berikutnya, mis. "<time>"
export function inspectInput(value, hasList) {
  if (value[0] !== "/") return { segs: [{ text: value, color: "white" }], tip: null };
  const res = parseLine(value), segs = [];
  let at = 0;
  for (const sp of res.spans) {
    if (sp.start > at) segs.push({ text: value.slice(at, sp.start), color: "white" });
    if (sp.end > sp.start) segs.push({ text: value.slice(sp.start, sp.end), color: sp.color });
    at = Math.max(at, sp.end);
  }
  if (at < value.length) segs.push({ text: value.slice(at), color: "white" });

  let tip = null;
  if (res.error && !hasList) {
    if (value.slice(res.error.cursor).trim() !== "") tip = { text: res.error.full, at: res.error.cursor };
    else if (res.pending && res.pending.length) tip = { text: usageOf(res.pending), at: value.length };
  }
  return { segs, tip };
}
