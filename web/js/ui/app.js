// App state and everything that touches the keyboard. The pages only draw and call these.
import * as backup from "../core/backup.js";
import * as ex from "../core/extras.js";
import { DeviceError, NOTHING, Replay, RetroKeyboard, change, changesTo, changesToRestore, encodeAction, hex, macroChanges, mappingLabel, profileOf } from "../core/protocol.js";
import { compile, comboName, sameMacros } from "../core/macros.js";
import * as store from "../core/store.js";
import * as hid from "../core/webhid.js";
import { MODELS } from "../data/catalog.js";
import { h } from "./dom.js";
import { KEYBOARD, VERSION, app, desktop, isLinux } from "./state.js";
import { drawPage, drawSide, firstRun } from "./pages.js";
import * as controller from "./pad.js";

export * from "./state.js";
export const live = () => app.source === "live";
export const canChange = () => live() && app.state.complete && app.state.profile !== null && !app.busy && app.finder.phase === "idle";

/** Like canChange, but also true for a keyboard that has no profile yet. */
export const canLoad = () => live() && app.state.complete && !app.busy && app.finder.phase === "idle";

// ---- drawing -------------------------------------------------------------
const root = document.getElementById("app");
const side = h("aside", { "aria-label": "Menu" }), main = h("main", { id: "main", tabindex: -1 });
let place = "";
export function render() {
  const active = document.activeElement?.closest?.("[data-id]")?.dataset.id, inMain = main.contains(document.activeElement);
  side.replaceChildren(...drawSide());
  const scroll = main.scrollTop;
  main.replaceChildren(...[drawPage()].flat(Infinity).filter(Boolean));
  main.scrollTop = place === location.hash ? scroll : 0;
  place = location.hash;
  if (active) (inMain ? main : side).querySelector(`[data-id="${CSS.escape(active)}"]`)?.focus({ preventScroll: true });
}
export const go = (path) => { if (location.hash === `#${path}`) render(); else location.hash = path; };
export const route = () => location.hash.slice(1).split("/").map(decodeURIComponent);
export function say(kind, text, action) {
  app.notice = text ? { kind, text, action } : null;
  document.getElementById("live").textContent = text ?? "";
  render();
}
const explain = (error) => {
  if (error instanceof DeviceError) return error.message;
  console.error(error);
  return `Something unexpected went wrong: ${error.message}`;
};

// ---- devices -------------------------------------------------------------
export const myDevices = () => {
  const kept = store.get("my_devices", [KEYBOARD]).filter((k) => MODELS.some((m) => m.key === k));
  return [...new Set([...kept, ...app.others.map((d) => hid.describe(d).key)])];
};
export function keepDevice(key, keep) {
  const kept = store.get("my_devices", [KEYBOARD]).filter((k) => k !== key);
  store.set("my_devices", keep ? [...kept, key] : kept);
  go(keep ? `device/${key}` : "all");
}

async function lookForDevices() {
  if (!hid.supported()) return;
  const all = await navigator.hid.getDevices();
  app.others = all.filter((d) => d.vendorId === hid.VENDOR && d.productId !== 0x5200);
  const found = all.find(hid.isKeyboard) ?? null;
  const isNew = found && found !== app.device;
  if (!found && live()) { app.state = app.source = null; }
  app.device = found;
  controller.found(all.find(hid.isController) ?? null);
  render();
  if (isNew) await read();
}

export async function connect(filters = [hid.KEYBOARD_FILTER]) {
  try {
    const picked = await navigator.hid.requestDevice({ filters });
    if (!picked.length) return say("warn", "No device was chosen. Check it's connected by cable and, for the keyboard, that its left dial is set to Off.");
    const again = picked.some((d) => d === app.device);
    await lookForDevices();
    if (again) return await read();
    const other = picked.find((d) => !hid.isKeyboard(d));
    if (other) go(`device/${hid.describe(other).key}`);
  } catch (error) { say("bad", explain(error)); }
}
export const connectAny = () => connect([{ vendorId: hid.VENDOR }]);

function failed(error, after = "") {
  if (error.denied && isLinux) return say("warn", desktop ? "Linux needs your permission before the app can use the keyboard. You only do this once."
    : "Linux is blocking your browser from using the keyboard. A one-off setup fixes that.", "linux");
  say("bad", `${explain(error)}${after}`);
}

/** Runs one job with the keyboard at a time. */
async function withKeyboard(label, work) {
  if (app.busy || !app.device) return;
  app.busy = label;
  app.notice = null;
  render();
  try { return await hid.withKeyboard(app.device, work); } finally { app.busy = ""; }
}

export async function read() {
  if (app.finder.phase !== "idle" || app.busy) return;
  try {
    const state = await withKeyboard("Reading your keyboard…", (t) => new RetroKeyboard(t).readState());
    if (!state) return;
    const { connection, product, id } = hid.describe(app.device);
    Object.assign(app, { state, source: "live", identity: { usb_id: id, product, connection } });
    if (store.get("finder_backup", "")) say("warn", "The button finder didn't finish, so some plug-in buttons may type numbers.", "finder");
    else if (state.usedHello) say("warn", "I had to wake the keyboard's settings mode to read it. If your custom keys stop working, unplug the cable and plug it back in.");
    else if (!state.complete) say("warn", "I read the profile, but the keyboard didn't say what every custom key does. Try reading it again.");
    else render();
  } catch (error) {
    if (live()) app.state = app.source = null;             // don't leave old settings looking current
    failed(error, " Check the cable, and that the left dial is set to Off.");
  }
}

export async function toggleSample() {
  if (app.source === "sample") { Object.assign(app, { state: null, source: null, notice: null }); return render(); }
  try {
    const sample = await (await fetch("data/gogo.json")).json();
    const state = await new RetroKeyboard(new Replay(sample.exchanges)).readState();
    Object.assign(app, { state, source: "sample", identity: sample.device, notice: null });
    render();
  } catch (error) { say("bad", explain(error)); }
}

// ---- plug-in buttons -----------------------------------------------------
export const pad = (id) => {
  const [kind, jack, control] = String(id ?? "").split("_");
  const extra = kind === "pad" ? app.extras[jack] : null;
  return extra ? { name: ex.controlName(jack, extra, control), code: extra.codes[control] ?? null } : null;
};
/** A macro that's just one shortcut reads as that shortcut. */
export function macroLabel(m) {
  const mods = m.steps.filter(([kind]) => kind === 0x83).map(([, v]) => v), keys = m.steps.filter(([kind]) => kind === 0x81);
  try { if (m.repeats === 1 && keys.length === 1 && JSON.stringify(compile([{ combo: { mods, key: keys[0][1] } }])) === JSON.stringify(m.steps)) return comboName(mods, keys[0][1]); } catch { /* not one of ours */ }
  return `Macro "${m.name || "no name"}"`;
}
export function labelOf(position) {
  const macro = app.state?.macros?.find((x) => x.position === position);
  if (macro) return macroLabel(macro);
  const m = app.state?.mappings.find((x) => x.position === position);
  if (!m || (ex.CODES.includes(position) && m.action?.raw === hex(NOTHING))) return null;
  return opens(m.action?.raw) ?? mappingLabel(m);
}

// ---- buttons that open things (desktop app) --------------------------------
const SPARE = { F14: 0x69, F15: 0x6a, F16: 0x6b, F17: 0x6c, F18: 0x6d };
export const spareAction = (key) => encodeAction(0x07, SPARE[key]);
/** "Open Steam" for a key that's set up to open something, otherwise null. */
export function opens(raw) {
  const key = Object.keys(SPARE).find((k) => hex(spareAction(k)) === raw), target = key && app.launch.slots[key];
  return target ? `Open ${target.name}` : null;
}
/** Which spare key to use: the one that already opens this, or one no button or saved profile needs. */
export function spareFor(target) {
  const { slots } = app.launch, keys = Object.keys(SPARE), saved = JSON.stringify(store.profiles());
  const used = (k) => { const raw = hex(spareAction(k)); return app.state?.mappings.some((m) => m.action?.raw === raw) || saved.includes(`"${raw}"`); };
  return keys.find((k) => slots[k]?.kind === target.kind && slots[k].value === target.value) ?? keys.find((k) => !slots[k] && !used(k)) ?? keys.find((k) => !used(k)) ?? null;
}
export async function putOpener(position, target, name) {
  if (!canChange()) return;
  try {
    const key = spareFor(target);
    if (!key) throw new DeviceError("All five spare keys are in use. Clear a button that opens something first, or remove it from any saved profile.");
    app.launch.slots = await desktop.launchSet(key, target);
    await applyOne(position, spareAction(key), name);
  } catch (error) { say("bad", `${error.message.replace(/^Error: /, "")} Nothing on the keyboard was changed.`); }
}
export async function removeOpener(key) {
  try { app.launch.slots = await desktop.launchRemove(key); render(); } catch (error) { say("bad", error.message); }
}
export function setExtras(extras) {
  app.extras = extras;
  store.set("extras", extras);
  render();
}

// ---- changes -------------------------------------------------------------
const keepBackup = async (state, name) => {
  const body = await backup.build(state, app.identity, { edition: app.edition, version: VERSION });
  const saved = await store.saveBackup(body);
  if (name) name.value = { file: saved, sha: body.sha256 };
};

/** Backs up, changes, checks. what is { changes, macros }, or a whole profile. Returns { error, saved }. */
async function write(label, what, onSaved) {
  const saved = {};
  let started = false;
  app.writing = true;
  try {
    const state = await withKeyboard(label, (t) => {
      started = true;
      const before = async (s) => { await keepBackup(s, saved); onSaved?.(saved.value); };
      const keyboard = new RetroKeyboard(t);
      return what.changes ? keyboard.apply(what.changes, app.state, before, what.macros) : keyboard.loadProfile(what, app.state, before);
    });
    if (!started) return { error: new DeviceError("The keyboard is busy. Try again in a moment.") };
    app.state = state;
    store.set("has_written", true);
    return { saved: saved.value };
  } catch (error) {
    if (started) app.state = app.source = null;
    return { error, saved: saved.value };
  } finally { app.writing = false; }
}

export async function applyChanges(changes, summary, macros) {
  if (!canChange()) return;
  go("keyboard/keys");
  const { error, saved } = await write("Changing the keyboard. Leave the cable in…", { changes, macros });
  if (error) return failed(error, saved ? ` A backup from just before is on the Backups tab. Press Read again to see what the keyboard has now.` : " Nothing was changed.");
  store.set("finder_backup", "");
  say("good", `Done and checked. ${summary}. If it doesn't respond, press the heart button off and on again.`);
}

/** Renames the keyboard's profile, or swaps in a whole new one. */
export async function putProfile(profile, done) {
  if (!canLoad()) return;
  const { error, saved } = await write("Changing the profile. Leave the cable in…", profile);
  if (error) return failed(error, saved ? " A backup from just before is on the Backups tab. Press Read again to see what the keyboard has now." : " Nothing was changed.");
  store.set("finder_backup", "");
  say("good", `${done} Press the heart button off and on again if the keys don't respond.`);
}

export const applyOne = (position, action, name) => {
  const c = change(position, action), label = opens(hex(action ?? [])) ?? c.label, { macros, mappings } = app.state;
  const idle = action && hex(action) === hex(NOTHING) && !mappings.some((m) => m.position === position);      // nothing to clear but a macro
  return applyChanges(idle ? [] : [c], `${name}: ${label}`, macros?.filter((m) => m.position !== position));
};

/** Gives a button a macro, clearing whatever it did before. */
export const putMacro = (macro, summary) => applyChanges(app.state.mappings.some((m) => m.position === macro.position) ? [change(macro.position, NOTHING)] : [], summary,
  [...app.state.macros.filter((m) => m.position !== macro.position), macro]);

export async function planRestore(body) {
  if (body.source !== "live") throw new DeviceError("That's sample data, so it can't be restored to a keyboard.");
  if (!canLoad()) throw new DeviceError("Connect your real keyboard first.");
  if (body.device.usb_id !== app.identity.usb_id) throw new DeviceError("That backup came from a different kind of keyboard.");
  const profile = profileOf(await backup.verify(body));
  const changes = changesTo(app.state, profile);
  return { profile, changes, macros: macroChanges(app.state, profile.macros, changes), rename: profile.name !== app.state.profile };
}

export async function saveNow() {
  try {
    const body = await backup.build(app.state, app.identity, { sample: app.source === "sample", edition: app.edition, version: VERSION });
    const name = await store.saveBackup(body);
    navigator.storage?.persist?.().catch(() => {});
    app.notice = { kind: "good", text: `Saved and checked: ${name}. Download a copy too, in case you ever clear this browser's data.` };
    go("keyboard/backups");
  } catch (error) { say("bad", `Not saved. ${explain(error)}`); }
}

// ---- button finder -------------------------------------------------------
const DIGITS = new Map(ex.CODES.map((code, i) => [code, encodeAction(0x07, 0x1e + i)]));      // keys 1 to 8
const finder = app.finder;
const ask = (note = "") => {
  if (!finder.queue.length) return stopFinder();
  const [jack, control] = finder.queue[0], extra = app.extras[jack];
  finder.text = `${note}${extra.kind === "stick" ? "Push" : "Press"} the ${ex.controlName(jack, extra, control)}`;
  render();
  document.getElementById("pane")?.focus();
};

export async function startFinder() {
  if (!canChange()) return;
  Object.assign(finder, { phase: "numbering", before: app.state, found: [], queue: ex.everyControl(app.extras),
    text: "Numbering the buttons. This takes about 10 seconds, so leave the cable in…" });
  finder.total = finder.queue.length;
  const have = new Map(app.state.mappings.map((m) => [m.position, m.action.raw]));
  const changes = [...DIGITS].filter(([code, a]) => have.get(code) !== hex(a)).map(([code, a]) => change(code, a));
  const macros = app.state.macros?.filter((m) => !ex.CODES.includes(m.position));       // put back at the end
  const { error } = changes.length || (macros && !sameMacros(macros, app.state.macros)) ? await write("Numbering the buttons…", { changes, macros }, (saved) => store.set("finder_backup", saved.sha)) : {};
  if (error) return endFinder(`${explain(error)} On the Keys tab, press Read again. If it offers to put your settings back, say yes.`);
  finder.phase = "listening";
  ask("Press the heart button off, then on again, so its light is on.\n");
}

export function heard(key) {
  const number = /^[1-8]$/.test(key) ? Number(key) - 1 : -1;
  if (finder.phase !== "listening" || !finder.queue.length) return;
  if (number < 0) return ask("That was a normal key.\n");
  const code = ex.CODES[number];
  if (finder.found.some((f) => f.code === code)) return ask("That one's already been found.\n");
  const [jack, control] = finder.queue.shift();
  finder.found.push({ jack, control, code });
  ask("Got it!\n");
}
export const skipButton = () => { finder.queue.shift(); ask(); };

export async function stopFinder() {
  if (finder.phase !== "listening") return;
  Object.assign(finder, { phase: "restoring", text: "Putting your settings back…" });
  render();
  // Keep what was learned, whatever happens next.
  const extras = structuredClone(app.extras);
  for (const { jack, control, code } of finder.found) {
    for (const e of Object.values(extras)) for (const c in e.codes) if (e.codes[c] === code) delete e.codes[c];
    extras[jack].codes[control] = code;
  }
  app.extras = extras;
  store.set("extras", extras);
  let error;
  try {
    if (!live()) throw new DeviceError("The keyboard was unplugged.");
    const changes = changesToRestore(app.state, finder.before);
    if (changes.length || !sameMacros(app.state.macros ?? [], finder.before.macros ?? [])) ({ error } = await write("Putting your settings back…", { changes, macros: finder.before.macros ?? undefined }));
  } catch (e) { error = e; }
  if (error) return endFinder(`${explain(error)} Your settings aren't back yet. Reconnect the keyboard, then press Put my settings back on the Keys tab.`);
  store.set("finder_backup", "");
  const n = finder.found.length;
  endFinder(n === finder.total ? "All found, and your settings are back. On the Keys tab, click a button to choose what it does."
    : n ? `Found ${n} of ${finder.total}, and your settings are back.`
    : "I didn't hear any of them, but your settings are back. Check the plugs are pushed right in and the heart light is on, then try again.");
}
function endFinder(text) { Object.assign(finder, { phase: "idle", queue: [], text }); render(); }

// ---- desktop app only ----------------------------------------------------
async function startDesktop() {
  app.system.ready = (await desktop.permission()).ready;
  if (desktop.launchState) app.launch = await desktop.launchState();
  if (!store.get("welcomed", false)) {
    const old = await desktop.oldSettings();                // from the earlier Linux app
    if (old?.extras && !store.get("extras", null)) setExtras(ex.load(old.extras));
    if (old?.edition && !store.get("edition", "")) { app.edition = old.edition; store.set("edition", old.edition); }
  }
  render();
  checkUpdate(true);
}
export async function allow() {
  try {
    await desktop.allow();
    app.system.ready = true;
    app.notice = null;
    render();
    await lookForDevices();
    if (app.device && !live()) await read();
    controller.opened(true);
    return "";
  } catch (error) { return error.message.replace(/^Error: /, ""); }
}
export async function checkUpdate(quiet = false) {
  const { system } = app;
  if (system.checking) return;
  if (!quiet) { Object.assign(system, { checking: true, updateText: "Checking…", updateGood: false }); render(); }
  const pause = new Promise((done) => setTimeout(done, quiet ? 0 : 700)), at = () => (quiet ? "" : ` Checked at ${new Date().toLocaleTimeString("en-GB")}.`);      // long enough to see it happen
  try {
    const u = system.update = await desktop.update();
    await pause;
    system.updateText = !u.ready ? "Update checks will switch on once the project is on GitHub." : u.isNew ? `Version ${u.latest} is out. You have ${u.current}.` : u.published === false ? `Nothing to update to yet. No version has been published on GitHub, and you have ${u.current}.${at()}` : `You have the latest version, ${u.current}.${at()}`;
    system.updateGood = u.ready && !u.isNew;
    system.checking = false;
    if (u.isNew && quiet && !app.notice) return say("good", `8BitRedo ${u.latest} is out. You'll find it in Settings.`);
  } catch (error) { await pause; Object.assign(system, { updateText: quiet ? "" : `${error.message}${at()}`, updateGood: false }); }
  system.checking = false;
  render();
}
export async function checkFirmware() {
  const { system } = app;
  Object.assign(system, { firmware: null, firmwareText: "Checking…" });
  render();
  try {
    system.keyboard = await desktop.keyboardVersion();
    system.firmware = await desktop.firmware();
    system.firmwareText = system.firmware.length ? "" : "8BitDo's list didn't include a keyboard I recognise. Use the links above to check.";
  } catch (error) { system.firmwareText = error.message; }
  render();
}

// ---- start ---------------------------------------------------------------
export async function installApp() {
  const prompt = app.install;
  if (!prompt) return;
  app.install = null;
  await prompt.prompt();
  render();
}
addEventListener("hashchange", () => { app.notice = null; render(); main.focus({ preventScroll: true }); controller.opened(); });
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); app.install = e; render(); });
addEventListener("appinstalled", () => { app.install = null; say("good", "Installed. You'll find 8BitRedo in your app menu."); });
addEventListener("beforeunload", (e) => { if (app.writing || finder.phase !== "idle") e.preventDefault(); });

root.replaceChildren(side, main);
render();
if (desktop) await startDesktop().catch(console.error);
if (hid.supported()) {
  navigator.hid.addEventListener("connect", () => lookForDevices().catch(failed));
  navigator.hid.addEventListener("disconnect", (e) => {
    if (e.device === app.device) {
      app.device = null;
      if (live()) app.state = app.source = null;
      if (finder.phase === "listening") stopFinder();
    }
    lookForDevices().catch(failed);
  });
  lookForDevices().catch(failed);
}
if (!store.get("welcomed", false)) firstRun(() => store.set("welcomed", true));
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
