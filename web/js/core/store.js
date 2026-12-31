// Choices and backups, kept in this browser. Reads never throw; saving a backup does.
import { DeviceError } from "./protocol.js";
import { fileName, verify as verifyKeyboard } from "./backup.js";

const PREFIX = "8bitredo:";
export function get(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + key));
    return value ?? fallback;
  } catch { return fallback; }
}
export function set(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; }
}

// ---- profiles kept by the app: [{ id, name, keys, updated }]
export const profiles = () => { const all = get("profiles", []); return Array.isArray(all) ? all.filter((p) => p?.id && p.name && Array.isArray(p.keys)) : []; };
export function saveProfile({ id = crypto.randomUUID(), name, keys, macros }) {
  const all = profiles(), at = all.findIndex((p) => p.id === id), one = { id, name, keys, ...(macros ? { macros } : {}), updated: new Date().toISOString() };
  if (at < 0) all.push(one); else all[at] = one;
  if (!set("profiles", all)) throw new DeviceError("There's no room to save that profile.");
  return one;
}
export const removeProfile = (id) => set("profiles", profiles().filter((p) => p.id !== id));

const KEEP = 60;
const everything = () => { const all = get("backups", []); return Array.isArray(all) ? all : []; };
export const backups = (format = "8bitredo-backup") => everything().filter((b) => b?.format === format);

/** Saves, reads back and checks. Throws if it can't, so nothing is written to a keyboard without one. */
export async function saveBackup(body, verify = verifyKeyboard) {
  await verify(body);
  const all = [body, ...backups(body.format).filter((b) => b.sha256 !== body.sha256)];
  // Keep the newest, plus the very first real one: that's the original setup.
  const first = all.findLast((b) => b.source === "live");
  const kept = all.slice(0, KEEP);
  if (first && !kept.includes(first)) kept.push(first);
  if (!set("backups", [...kept, ...everything().filter((b) => b?.format !== body.format)])) throw new DeviceError("This browser couldn't save a backup, so I stopped.");
  const back = backups(body.format).find((b) => b.sha256 === body.sha256);
  if (!back) throw new DeviceError("The backup wasn't there when I checked, so I stopped.");
  await verify(back);
  return fileName(back);
}
export const removeBackup = (sha) => set("backups", everything().filter((b) => b?.sha256 !== sha));
