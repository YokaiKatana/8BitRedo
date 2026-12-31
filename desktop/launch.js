// Buttons that open an app, folder or website. The button sends a spare key, and KDE runs launch.sh for it.
// KDE remembers a launcher's command until you next log in, so each key's command never changes. Only the small
// file it reads does.
"use strict";
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Linux gives F14 to F18 the names Launch 5 to 9, which Qt calls Launch 7 to B. F13 usually opens System Settings.
const KEYS = { F14: [0x10000a9, 0x100003d], F15: [0x10000aa, 0x100003e], F16: [0x10000ab, 0x100003f], F17: [0x10000ac, 0x1000040], F18: [0x10000ad, 0x1000041] };
const home = (env) => env.HOME || os.homedir();
const store = (env, key = "") => path.join(env.XDG_CONFIG_HOME || path.join(home(env), ".config"), "8BitRedo/launch", key);
const dataHome = (env) => env.XDG_DATA_HOME || path.join(home(env), ".local/share");
const fileName = (key) => `8bitredo-open-${key.toLowerCase()}.desktop`;
const entry = (env, key) => path.join(dataHome(env), "applications", fileName(key));
const known = (key) => { if (!Object.hasOwn(KEYS, key)) throw new Error("That isn't a spare key."); return key; };
const read = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return null; } };
function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.new`, text, { mode: 0o600 });
  fs.renameSync(`${file}.new`, file);
}

// ---- KDE -----------------------------------------------------------------
const call = (env, method, ...args) => new Promise((done, fail) => execFile("gdbus", ["call", "--session", "--timeout", "4", "--dest", "org.kde.kglobalaccel",
  "--object-path", "/kglobalaccel", "--method", `org.kde.KGlobalAccel.${method}`, ...args], { env, timeout: 6000 }, (error, out) => (error ? fail(error) : done(out))));
const list = (...words) => `[${words.map((w) => `'${w}'`).join(", ")}]`;
const id = (key) => list(fileName(key), "_launch", `8BitRedo ${key}`, `8BitRedo ${key}`);
const keysOf = async (env, key) => new Set([...(await call(env, "shortcutKeys", id(key))).matchAll(/\d{6,}/g)].map(([n]) => Number(n)));
const works = (env) => process.platform === "linux" && /kde/i.test(env.XDG_CURRENT_DESKTOP ?? "");

const quote = (text) => `"${text.replace(/[\\"`$]/g, "\\\\$&").replaceAll("%", "%%")}"`;
async function register(env, key) {
  const text = ["[Desktop Entry]", "Type=Application", `Name=8BitRedo ${key}`, "Comment=Opens what you chose in 8BitRedo", `Exec=/bin/sh ${quote(path.join(__dirname, "launch.sh"))} ${key}`,
    "NoDisplay=true", "StartupNotify=false", "X-KDE-GlobalAccel-CommandShortcut=true", ""].join("\n");
  if (read(entry(env, key)) !== text) put(entry(env, key), text);
  if ((await keysOf(env, key)).has(KEYS[key][0])) return;
  // A blank entry makes KDE load the launcher, which is how System Settings does it too.
  await call(env, "doRegister", list(fileName(key), "", `8BitRedo ${key}`, ""));
  await call(env, "unregister", fileName(key), "");
  for (const wanted of [KEYS[key], KEYS[key].slice(0, 1)]) {
    await call(env, "setForeignShortcutKeys", id(key), `[${wanted.map((n) => `([${n}, 0, 0, 0],)`).join(", ")}]`);
    if ((await keysOf(env, key)).has(KEYS[key][0])) return;
  }
  throw new Error(`KDE is already using ${key} for something else.`);
}

// ---- what each key opens -------------------------------------------------
function load(env, key) {
  const [kind, value, name] = (read(store(env, key)) ?? "").split("\n");
  return ["app", "folder", "website"].includes(kind) && value ? { kind, value, name: name || value } : null;
}
const all = (env) => Object.fromEntries(Object.keys(KEYS).map((key) => [key, load(env, key)]));

function check({ kind, value } = {}, env) {
  if (typeof value !== "string" || !value || value.length > 2000 || /[\0-\x1f\x7f]/.test(value)) throw new Error("That can't be opened from a button.");
  if (kind === "app") {
    const app = exports.apps(env).find((a) => a.id === value);
    if (!app) throw new Error("I can't find that app any more.");
    return { kind, value, name: app.name };
  }
  if (kind === "folder") {
    if (!path.isAbsolute(value) || !fs.statSync(value, { throwIfNoEntry: false })?.isDirectory()) throw new Error("I can't find that folder.");
    return { kind, value, name: path.basename(value) || value };
  }
  if (kind === "website") {
    let url;
    try { url = new URL(value); } catch { throw new Error("That isn't a full web address."); }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error("It has to be an ordinary web address, starting with https://");
    return { kind, value: url.href, name: url.host.replace(/^www\./, "") + (url.pathname === "/" ? "" : url.pathname).slice(0, 24) };
  }
  throw new Error("That can't be opened from a button.");
}

exports.state = (env = process.env) => ({ works: works(env), slots: all(env) });

exports.set = async (key, target, env = process.env) => {
  known(key);
  if (!works(env)) throw new Error("This needs the KDE Plasma desktop for now.");
  const { kind, value, name } = check(target, env);
  try { await register(env, key); } catch (error) {
    if (error.code === "ENOENT") throw new Error("I need a small tool called gdbus. Install the libglib2.0-bin package, then try again.");
    throw /KDE is already/.test(error.message) ? error : new Error("KDE didn't accept the shortcut, so nothing was changed.");
  }
  put(store(env, key), `${kind}\n${value}\n${name}\n`);
  return all(env);
};
exports.remove = async (key, env = process.env) => {
  known(key);
  fs.rmSync(store(env, key), { force: true });
  await call(env, "setForeignShortcutKeys", id(key), "@a(ai) []").catch(() => {});
  fs.rmSync(entry(env, key), { force: true });
  return all(env);
};
/** Checks KDE still has every launcher in use, such as after an update. Quiet if it can't. */
exports.refresh = async (env = process.env) => {
  if (works(env)) for (const [key, target] of Object.entries(all(env))) if (target) await register(env, key).catch(() => {});
};

// ---- installed apps ------------------------------------------------------
function describe(file) {
  const found = {};
  let inside = false;
  for (const line of (read(file) ?? "").split("\n")) {
    if (line.startsWith("[")) { if (inside) break; inside = line.trim() === "[Desktop Entry]"; continue; }
    const at = line.indexOf("=");
    if (inside && at > 0) found[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return found;
}
exports.apps = (env = process.env) => {
  const roots = [dataHome(env), ...(env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":"), path.join(dataHome(env), "flatpak/exports/share"), "/var/lib/flatpak/exports/share", "/var/lib/snapd/desktop"];
  const seen = new Map();                                // the first folder wins, as on the real menu
  for (const root of new Set(roots.filter((r) => path.isAbsolute(r)))) {
    const top = path.join(root, "applications");
    let files = [];
    try { files = fs.readdirSync(top, { recursive: true }); } catch { continue; }
    for (const file of files) {
      const name = file.replaceAll("/", "-");
      if (!file.endsWith(".desktop") || seen.has(name)) continue;
      const d = describe(path.join(top, file)), only = d.OnlyShowIn?.split(";").filter(Boolean), not = d.NotShowIn?.split(";") ?? [];
      const show = d.Type === "Application" && d.Name && d.Exec && d.NoDisplay !== "true" && d.Hidden !== "true" && d.Terminal !== "true" && (!only || only.includes("KDE")) && !not.includes("KDE");
      seen.set(name, show ? { id: path.join(top, file), name: d.Name } : null);
    }
  }
  return [...seen.values()].filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "en"));
};
