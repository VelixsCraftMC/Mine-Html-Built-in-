// Kombinasi tombol sebagai teks: modifier (urutan Ctrl, Alt, Shift, Meta) + kode tombol, dipisah "+".
//   "KeyW"   "Alt+KeyQ"   "Shift+Digit1"   "Mouse0" (klik kiri)   "Ctrl+Mouse2"   "ShiftLeft" (modifier sebagai tombol sendiri)
// Kode tombol = KeyboardEvent.code (tidak tergantung tata letak papan ketik); Mouse0/1/2/3/4 = MouseEvent.button.
const MOD_OF = {
  ControlLeft: "Ctrl", ControlRight: "Ctrl", AltLeft: "Alt", AltRight: "Alt",
  ShiftLeft: "Shift", ShiftRight: "Shift", MetaLeft: "Meta", MetaRight: "Meta"
};
const NAMES = {
  Space: "Space", Enter: "Enter", Tab: "Tab", Backspace: "Backspace", Slash: "/", Backquote: "`", Minus: "-", Equal: "=",
  BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Backslash: "\\",
  ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", CapsLock: "Caps Lock",
  ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ControlLeft: "Left Ctrl", ControlRight: "Right Ctrl",
  AltLeft: "Left Alt", AltRight: "Right Alt", MetaLeft: "Left Meta", MetaRight: "Right Meta"
};
const MOUSE = ["Left Click", "Middle Click", "Right Click"];
const VALID = /^(?:(?:Ctrl|Alt|Shift|Meta)\+)*[A-Za-z0-9]+$/;

export const isModCode = code => code in MOD_OF;
export const validCombo = c => typeof c === "string" && VALID.test(c);

// Modifier yang sedang ditahan pada event, tidak termasuk tombol itu sendiri (menekan Shift kiri = tanpa modifier)
export function modsOf(e, code) {
  const own = MOD_OF[code], r = [];
  if (e.ctrlKey && own !== "Ctrl") r.push("Ctrl");
  if (e.altKey && own !== "Alt") r.push("Alt");
  if (e.shiftKey && own !== "Shift") r.push("Shift");
  if (e.metaKey && own !== "Meta") r.push("Meta");
  return r;
}

export const comboOf = (e, code) => modsOf(e, code).concat(code).join("+");

export function parse(combo) {
  const p = combo.split("+");
  return { code: p[p.length - 1], mods: p.slice(0, -1) };
}

// Cocok bila kode sama dan semua modifier kombinasi ditahan. Modifier lebih boleh hanya Shift (jongkok sambil jalan/menekan slot);
// Ctrl/Alt/Meta ekstra tidak (supaya Ctrl+W browser tidak ikut menjadi "maju").
export function matches(p, code, held) {
  return p.code === code && p.mods.every(m => held.includes(m)) && held.every(m => m === "Shift" || p.mods.includes(m));
}

export function codeName(code) {
  if (NAMES[code]) return NAMES[code];
  let m = /^(?:Key|Digit)(.)$/.exec(code);
  if (m) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return "Num " + m[1];
  if ((m = /^Mouse(\d)$/.exec(code))) return MOUSE[+m[1]] || "Mouse " + (+m[1] + 1);
  return code;
}

export function label(combo) {
  const p = parse(combo);
  return p.mods.concat(codeName(p.code)).join(" + ");
}

export const labelAll = list => (list.length ? list.map(label).join(" / ") : "None");
