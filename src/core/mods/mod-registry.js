import { Registry } from "../registry/registry.js";

// Daftar mod terpasang (hasil parseHm + status). Definisi = { id, name, version, description, authors, license, icon, links,
// depends, library, badges, entry, configScreen, order } ditambah isian runtime yang diisi pemuat:
//   builtin  true bila mod bawaan game        state  "pending" | "loaded" | "error"        error  pesan bila state "error"
// Id yang sama menimpa definisi lama (sama seperti registry lain).
export const ModRegistry = new Registry("Mod", def =>
  typeof def.name === "string" && typeof def.version === "string" ? null : "name dan version wajib berupa string");

// Jumlah mod menurut status (untuk judul ModsScreen dan placeholder %mods:count%)
export function modCounts() {
  const list = ModRegistry.list();
  let loaded = 0;
  for (let i = 0; i < list.length; i++) if (list[i].state === "loaded") loaded++;
  return { total: list.length, loaded };
}
