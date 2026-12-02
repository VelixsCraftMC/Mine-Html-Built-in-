import { CHAT_COLORS } from "../chat/chat-config.js";

// Parser tag teks Placeholder API -> segmen [{ text, color }] untuk pixel-text/chat.
//   <red>..</>  <#ff8800>..</>   warna (16 nama chat atau #rrggbb); </> atau </nama> menutup tag terakhir
//   <rb>..</>  <rb sat:0.8>      pelangi per huruf          <gradient #ff0000 #0000ff>..</>   gradasi per huruf
//   <b> <i> <u> <st> <obf>       diterima tetapi diabaikan (font pixel tidak punya gaya)      <reset>   tutup semua
//   \<  menulis "<" biasa. Tag tak dikenal dibiarkan sebagai teks, jadi "a < b" aman.
const TAG_RE = /^<(\/?)([a-z#][\w#.:-]*)((?:\s+[^<>]+)?)>/i;
const PLAIN = new Set(["b", "bold", "i", "italic", "u", "underline", "st", "strikethrough", "obf", "obfuscated"]);
const HEX = /^#[0-9a-f]{6}$/i;
const hex2 = n => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

function hsv(h, s, v) {
  const f = n => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return "#" + hex2(f(5) * 255) + hex2(f(3) * 255) + hex2(f(1) * 255);
}

function mix(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), ch = s => ((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t;
  return "#" + hex2(ch(16)) + hex2(ch(8)) + hex2(ch(0));
}

// Satu tag pembuka -> gaya { color } | { rainbow, sat } | { gradient: [a, b] } | {} (diabaikan) | null (bukan tag)
function styleOf(name, args) {
  const n = name.toLowerCase();
  if (CHAT_COLORS[n] || HEX.test(n)) return { color: n };
  if (n === "rb" || n === "rainbow") {
    const m = /sat:([\d.]+)/.exec(args);
    return { rainbow: true, sat: m ? Math.min(1, +m[1]) : 1 };
  }
  if (n === "gradient" || n === "gr") {
    const c = args.trim().split(/\s+/).filter(t => CHAT_COLORS[t] || HEX.test(t)).map(t => CHAT_COLORS[t] || t);
    return c.length >= 2 ? { gradient: [c[0], c[c.length - 1]] } : {};
  }
  return PLAIN.has(n) ? {} : null;
}

// Satu potongan teks dengan satu gaya -> segmen (efek = satu segmen per huruf)
function emit(out, text, st) {
  if (!text) return;
  if (st.rainbow || st.gradient) {
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const t = chars.length > 1 ? i / (chars.length - 1) : 0;
      out.push({ text: chars[i], color: st.rainbow ? hsv(t, st.sat, 1) : mix(st.gradient[0], st.gradient[1], t) });
    }
    return;
  }
  const color = st.color || "white", last = out[out.length - 1];
  if (last && last.color === color) last.text += text;
  else out.push({ text, color });
}

export function parseTags(input) {
  const s = String(input), out = [], stack = [];
  let buf = "", i = 0;
  const top = () => { for (let k = stack.length - 1; k >= 0; k--) { const e = stack[k].style; if (e.color || e.rainbow || e.gradient) return e; } return {}; };
  const flush = () => { emit(out, buf, top()); buf = ""; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === "\\" && s[i + 1] === "<") { buf += "<"; i += 2; continue; }
    const m = ch === "<" ? TAG_RE.exec(s.slice(i, i + 80)) : null;
    if (m) {
      const closing = m[1] === "/", name = m[2].toLowerCase();
      if (closing) {
        flush();
        for (let k = stack.length - 1; k >= 0; k--) if (stack[k].name === name) { stack.splice(k, 1); break; }
        i += m[0].length; continue;
      }
      if (name === "reset") { flush(); stack.length = 0; i += m[0].length; continue; }
      const style = styleOf(name, m[3]);
      if (style) { flush(); stack.push({ name, style }); i += m[0].length; continue; }
    } else if (ch === "<" && s.startsWith("</>", i)) {
      flush(); stack.pop(); i += 3; continue;
    }
    buf += ch; i++;
  }
  flush();
  return out;
}

// Teks polos tanpa tag (untuk pencarian)
export function stripTags(input) {
  return parseTags(input).map(p => p.text).join("");
}
