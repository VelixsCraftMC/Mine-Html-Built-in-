import { advance } from "../chat/pixel-text.js";

// Pecah segmen berwarna [{ text, color, bold?, underline? }] per kata menjadi baris-baris <= maxW px GUI; warna tiap huruf dipertahankan.
// "\n" = baris baru paksa. Kata yang lebih panjang dari satu baris dipotong per huruf.
// measure(ch) -> lebar huruf (bawaan: advance pixel-text; bisa diganti untuk uji di luar peramban).
export function wrapSegs(segs, maxW, measure = advance) {
  const chars = [];
  for (let i = 0; i < segs.length; i++) for (const ch of String(segs[i].text)) chars.push({ ch, color: segs[i].color, bold: !!segs[i].bold, underline: !!segs[i].underline });
  const lines = [];
  const adv = c => measure(c.ch) + (c.bold ? 1 : 0);   // huruf bold lebih lebar 1 px
  let line = [], w = 0, word = [], ww = 0;
  const push = () => { lines.push(join(line)); line = []; w = 0; };
  const putWord = () => {
    if (!word.length) return;
    if (w && w + ww > maxW) push();
    for (let i = 0; i < word.length; i++) {
      const cw = adv(word[i]);
      if (w && w + cw > maxW) push();
      line.push(word[i]); w += cw;
    }
    word = []; ww = 0;
  };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c.ch === "\n") { putWord(); push(); continue; }
    word.push(c); ww += adv(c);
    if (c.ch === " ") putWord();   // spasi ikut kata di belakangnya, jadi tidak pernah membuka baris baru
  }
  putWord();
  if (line.length || !lines.length) push();
  return lines;
}

// [{ch,color}] -> segmen dengan huruf berwarna sama digabung; spasi di ujung baris dibuang
function join(chars) {
  let end = chars.length;
  while (end > 0 && chars[end - 1].ch === " ") end--;
  const out = [];
  for (let i = 0; i < end; i++) {
    const last = out[out.length - 1];
    const c = chars[i];
    if (last && last.color === c.color && !!last.bold === c.bold && !!last.underline === c.underline) last.text += c.ch;
    else {
      const seg = { text: c.ch, color: c.color };
      if (c.bold) seg.bold = true;
      if (c.underline) seg.underline = true;
      out.push(seg);
    }
  }
  return out;
}
