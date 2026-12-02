import { ModRegistry } from "./mod-registry.js";

// Pohon mod: sebuah mod boleh punya induk (def.parent = id). Induk yang tidak terpasang diabaikan, jadi anaknya tampil sebagai mod biasa.
export function parentOf(def) {
  return def.parent && def.parent !== def.id ? ModRegistry.get(def.parent) || null : null;
}

export function childrenOf(id) {
  return ModRegistry.list().filter(m => m.parent === id && m.id !== id);
}

export function topLevel() {
  return ModRegistry.list().filter(m => !parentOf(m));
}
