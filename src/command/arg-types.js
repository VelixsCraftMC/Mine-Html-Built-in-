import { CommandError } from "./syntax.js";
import { MobTypes } from "../features/mobs/mob-types.js";

// Tipe argumen command. Bentuk: { parse(reader) -> nilai (melempar reader.fail bila salah), suggest?({ ctx, current, values }) -> string[] }
// suggest sudah menyaring sesuai teks yang diketik (current).

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// Bilangan desimal ("Expected float" bila kosong)
export function floatArg() {
  return { parse: readFloat };
}

function readFloat(r) {
  const s = r.cursor, t = r.readWhile(/[0-9.\-]/);
  if (!t) throw r.fail("Expected float", s);
  const v = Number(t);
  if (!Number.isFinite(v)) throw r.fail(`Invalid float '${t}'`, s);
  return v;
}

const UNITS = Object.freeze({ d: 24000, s: 20, t: 1 }); // hari, detik, tick

// Waktu: angka + satuan opsional (d = hari, s = detik, t = tick; tanpa satuan = tick). Hasil = jumlah tick bulat.
export function timeArg() {
  return {
    parse(r) {
      const v = readFloat(r), s = r.cursor, unit = r.readWhile(/[a-z]/);
      if (unit && !hasOwn(UNITS, unit)) throw r.fail("Invalid unit", s);
      return Math.round(v * (unit ? UNITS[unit] : 1));
    },
    suggest({ current }) {
      return /^-?\d*\.?\d+$/.test(current) ? Object.keys(UNITS).map(u => current + u) : [];
    }
  };
}

// ID sumber daya "namespace:path"; tanpa namespace dianggap minecraft:. names() = daftar path yang dikenal (untuk saran).
export function resourceArg(names) {
  return {
    parse(r) {
      const s = r.cursor, t = r.readWhile(/[0-9a-z_:/.\-]/);
      if (!t || t.split(":").length > 2) throw r.fail("Invalid ID", s);
      return t.includes(":") ? t : "minecraft:" + t;
    },
    suggest({ current }) {
      const low = current.toLowerCase();
      return names().map(n => "minecraft:" + n).filter(id => id.startsWith(low) || id.slice(10).startsWith(low));
    }
  };
}

// Bilangan bulat dalam rentang [min, max] (pesan error sama dengan Minecraft Java)
export function integerArg(min = -2147483648, max = 2147483647) {
  return {
    parse(r) {
      const s = r.cursor, t = r.readWhile(/[0-9\-]/);
      if (!t) throw r.fail("Expected integer", s);
      if (!/^-?\d+$/.test(t)) throw r.fail(`Invalid integer '${t}'`, s);
      const v = Number(t);
      if (v < min) throw r.fail(`Integer must not be less than ${min}, found ${v}`, s);
      if (v > max) throw r.fail(`Integer must not be more than ${max}, found ${v}`, s);
      return v;
    }
  };
}

// Boolean "true" | "false" (pesan error sama dengan Minecraft Java)
export function boolArg() {
  return {
    parse(r) {
      const s = r.cursor, t = r.readWhile(/[a-z]/);
      if (t === "true") return true;
      if (t === "false") return false;
      throw r.fail(t ? `Invalid bool, expected true or false but found '${t}'` : "Expected bool", s);
    },
    suggest({ current }) { return ["true", "false"].filter(v => v.startsWith(current)); }
  };
}

// ID item/blok "minecraft:nama" (label = kata di pesan error: item | block type). known() = daftar nama yang ada; selain itu "Unknown item 'id'" di posisi awal argumen (seperti Java).
export function itemArg(known, label = "item") {
  const base = resourceArg(known);
  return {
    parse(r) {
      const s = r.cursor, id = base.parse(r);
      if (!id.startsWith("minecraft:") || !known().includes(id.slice(10))) throw r.fail(`Unknown ${label} '${id}'`, s);
      return id;
    },
    suggest: base.suggest
  };
}

// Target pemain: @s @p @a @r atau nama pemain. @e ditolak (hanya pemain yang boleh), seperti command give Java.
// Hasil { selector: "s"|"p"|"a"|"r"|null, name: string|null }. Opsi selektor "[...]" dibaca tetapi diabaikan.
export function playersArg() {
  return {
    parse(r) {
      const s = r.cursor;
      if (r.peek() === "@") {
        r.cursor++;
        const t = r.readWhile(/[a-z]/);
        if (t === "e") throw r.fail("Only players may be affected by this command, but the provided selector includes entities", s);
        if (!["s", "p", "a", "r"].includes(t)) throw r.fail(`Unknown selector type '@${t}'`, s);
        if (r.peek() === "[") {
          r.readWhile(/[^\]\s]/);
          if (r.peek() !== "]") throw r.fail("Expected end of options", r.cursor);
          r.cursor++;
        }
        return { selector: t, name: null };
      }
      const name = r.readWhile(/\w/);
      if (!name || name.length > 16) throw r.fail("Invalid name or UUID", s);
      return { selector: null, name };
    },
    suggest({ ctx, current }) {
      const low = current.toLowerCase();
      return ["@a", "@p", "@r", "@s", ctx.options.playerName].filter(n => n.toLowerCase().startsWith(low));
    }
  };
}

// Pemain yang terkena target (game satu pemain: @s/@p/@a/@r = pemain ini; nama harus cocok dengan playerName)
export function resolvePlayers(ctx, target) {
  const me = ctx.options.playerName;
  if (target.selector || target.name.toLowerCase() === me.toLowerCase()) return [me];
  throw new CommandError("No player was found");
}

// Target entitas: @e (semua entitas: pemain dan mob, seperti Java), @s @p @a @r (pemain ini), atau nama pemain.
// Opsi [type=<id>]: @e[type=chicken] = hanya mob jenis itu; @e[type=player] = hanya pemain. Hasil { selector, name, type }
// (type = id mob tanpa \"minecraft:\", \"player\", atau null). Pemain yang bukan target tidak diperiksa di sini.
export function entitiesArg() {
  return {
    parse(r) {
      const s = r.cursor;
      if (r.peek() === "@") {
        r.cursor++;
        const t = r.readWhile(/[a-z]/);
        if (!["s", "p", "a", "r", "e"].includes(t)) throw r.fail(`Unknown selector type '@${t}'`, s);
        let type = null;
        if (r.peek() === "[") {
          const at = r.cursor;
          r.cursor++;
          const body = r.readWhile(/[^\]\s]/);
          if (r.peek() !== "]") throw r.fail("Expected end of options", r.cursor);
          r.cursor++;
          type = readEntityOptions(r, body, at);
        }
        return { selector: t, name: null, type };
      }
      const name = r.readWhile(/\w/);
      if (!name || name.length > 16) throw r.fail("Invalid name or UUID", s);
      return { selector: null, name, type: null };
    },
    suggest({ ctx, current }) {
      const low = current.toLowerCase();
      return ["@a", "@e", "@p", "@r", "@s", ctx.options.playerName].filter(n => n.toLowerCase().startsWith(low));
    }
  };
}

// Opsi selektor "type=..." (dipisah koma). Hanya type yang dikenal: pemain ("player") atau id mob terdaftar.
function readEntityOptions(r, body, at) {
  let type = null;
  for (const part of body.split(",")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const key = eq < 0 ? part : part.slice(0, eq), val = eq < 0 ? "" : part.slice(eq + 1);
    if (key !== "type") throw r.fail(`Unknown option '${key}'`, at);
    const id = val.replace(/^minecraft:/, "");
    if (id !== "player" && !MobTypes.get(id)) throw r.fail(`Unknown entity type '${val}'`, at);
    type = id;
  }
  return type;
}

// Entitas yang kena target: { kind: "player" } atau { kind: "mob", mob }.
//   @e  = pemain + semua mob hidup (yang sedang roboh tidak ikut); @s/@p/@a/@r/nama = pemain ini saja.
//   [type=...] menyaring: mob jenis tertentu, atau pemain saja. Tidak ada yang cocok = "No entity was found".
export function resolveEntities(ctx, target) {
  const me = ctx.options.playerName, out = [];
  const onlyPlayers = target.type === "player", mobType = target.type && !onlyPlayers ? target.type : null;
  if (target.selector === null) {
    if (!mobType && target.name.toLowerCase() === me.toLowerCase()) out.push({ kind: "player" });
  } else {
    if (!mobType) out.push({ kind: "player" });
    if (target.selector === "e" && !onlyPlayers && ctx.mobs) {
      for (const m of ctx.mobs.mobs) {
        if (m.dying || m.dead || (mobType && m.type.id !== mobType)) continue;
        out.push({ kind: "mob", mob: m });
      }
    }
  }
  if (out.length === 0) throw new CommandError("No entity was found");
  return out;
}

// Koordinat: angka ("5", "-2.5") atau relatif ("~", "~3"). Hasil { rel, v, dec } (dec = ada titik desimal).
export function coordArg() {
  return {
    parse(r) {
      const s = r.cursor, rel = r.peek() === "~";
      if (rel) r.cursor++;
      const t = r.readWhile(/[0-9.\-]/);
      if (!rel && !t) throw r.fail("Expected float", s);
      const v = t ? Number(t) : 0;
      if (!Number.isFinite(v)) throw r.fail(`Invalid float '${t}'`, s);
      return { rel, v, dec: t.includes(".") };
    },
    suggest({ current }) { return current === "" ? ["~"] : []; }
  };
}

// Nilai koordinat akhir. base = posisi pemain pada sumbu itu; center = tanpa titik desimal diberi +0.5 (pusat blok, seperti Java)
export function resolveCoord(c, base, center = false) {
  if (c.rel) return base + c.v;
  return c.v + (center && !c.dec ? 0.5 : 0);
}

// Sisa baris sebagai satu teks (mis. pesan /say)
export function greedyArg() {
  return {
    parse(r) {
      const t = r.text.slice(r.cursor);
      if (!t.trim()) throw r.fail("Expected message", r.cursor);
      r.cursor = r.text.length;
      return t;
    }
  };
}
