// What each page looks like.
import { COVERS, NOT_COVERED, fileName, verify } from "../core/backup.js";
import * as ex from "../core/extras.js";
import { NAME_LIMIT, changesTo, cleanName, decodeAction, defaultAction, hex, profileOf, sameKeys, unhex } from "../core/protocol.js";
import { describeSteps } from "../core/macros.js";
import * as store from "../core/store.js";
import { describe, report, supported } from "../core/webhid.js";
import { CATEGORIES, MODELS, NEXT, SOFTWARE } from "../data/catalog.js";
import { POSITIONS } from "../data/keys.js";
import { LOOKS } from "../data/looks.js";
import * as A from "./app.js";
import { extraPicture, keyboard, picture, wordmark } from "./art.js";
import { drawing } from "./pictures.js";
import { titled } from "./capture.js";
import { controllerPage, padColour } from "./pad.js";
import { keyTestTab } from "./keytest.js";
import { picker } from "./picker.js";
import { app, desktop } from "./state.js";
import { button, copyButton, dialog, download, h, select } from "./dom.js";

const look = () => LOOKS[app.edition] ?? LOOKS[""];
const p = (text, cls) => h("p", { class: cls }, text);
const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
const card = (...children) => h("section", { class: "card" }, children);
const row = (...children) => h("div", { class: "row" }, children);

const CONTROL_HELP = {
  mode: ["Connection dial", "Chooses Bluetooth, Off or 2.4 GHz wireless.", "Set it to Off when using the USB cable with this app."],
  volume: ["Volume dial", "Turns your computer's sound up and down.", "It isn't part of the profile we read."],
  pair: ["Pairing button", "Pairs the keyboard over Bluetooth or with its receiver.", ""],
  star: ["Star button", "Maps a key directly on the keyboard, without any software.", "Those changes are stored separately, so this app can't see them."],
  profile: ["Profile button", "Switches your software profile on and off.", "Your custom keys only work while its light is on."],
  power: ["Power light", "Red here means the app has read your real keyboard.", ""],
};

// ---- menu ----------------------------------------------------------------
export function drawSide() {
  const [page, key] = A.route(), others = new Map(app.others.map((d) => [describe(d).key, describe(d)]));
  const current = page === "device" ? key : page === "all" || page === "settings" ? page : A.KEYBOARD;
  const item = (id, name, note, path) => h("button", { type: "button", "data-id": `nav ${id}`, "aria-current": id === current && "page",
    onclick: () => A.go(path) }, name, note && h("span", {}, note));
  return [h("div", {}, wordmark()), h("div", { class: "section" }, "MY DEVICES"),
    A.myDevices().map((k) => k === A.KEYBOARD ? item(k, "Retro Keyboard", app.device ? "Connected" : "Not connected", "keyboard/keys")
      : item(k, MODELS.find((m) => m.key === k)?.name ?? others.get(k).name, others.has(k) ? "Connected" : "Not connected", `device/${k}`)),
    supported() && h("button", { type: "button", "data-id": "connect any", onclick: A.connectAny }, "+ Connect a device"),
    h("div", { class: "push" }), item("all", "All devices", "", "all"), item("settings", "Settings", "", "settings"),
    h("div", { class: "foot" }, `Version ${A.VERSION}`, h("br"), "Unofficial, not made by 8BitDo.")].flat().filter(Boolean);
}

export function drawPage() {
  const [page, sub] = A.route();
  document.title = titled();
  if (page === "all") return allDevices();
  if (page === "settings") return settings();
  if (page === "device" && sub && sub !== A.KEYBOARD) return devicePage(sub);
  const tabs = { keys: ["Keys", keysTab], buttons: ["Plug-in buttons", buttonsTab], test: ["Test", keyTestTab], profiles: ["Profiles", profilesTab], backups: ["Backups", backupsTab], firmware: ["Firmware", firmwareTab] };
  const tab = tabs[sub] ? sub : "keys";
  return [h("div", { class: "tabs", role: "tablist", "aria-label": "Retro Keyboard" }, Object.entries(tabs).map(([id, [name]]) =>
    h("button", { type: "button", role: "tab", "data-id": `tab ${id}`, "aria-selected": String(id === tab), onclick: () => A.go(`keyboard/${id}`) }, name))),
    notice(), tabs[tab][1]()];
}

function notice() {
  if (!app.notice) return null;
  const { kind, text, action } = app.notice;
  const act = { linux: () => desktop ? allowButton() : button("Linux setup", linuxSetup, { primary: true }),
    extras: () => button("Undo", () => { app.notice = null; A.setExtras(app.undoExtras); }),
    finder: () => button("Put my settings back", () => {
      const body = store.backups().find((b) => b.sha256 === store.get("finder_backup", ""));
      if (body) restore(body); else A.say("bad", "I can't find that backup in this browser. Choose another on the Backups tab.");
    }, { primary: true }) }[action];
  return h("section", { class: `card ${kind === "good" ? "happy" : "notice"}` }, act ? h("div", { class: "row" }, h("p", { class: "grow" }, text), act()) : p(text));
}

// ---- keys ----------------------------------------------------------------
/** What every custom key and plug-in button does, and what each is called. */
function jobs() {
  const { state } = app;
  const mapped = {}, names = { ...POSITIONS, ...Object.fromEntries(Object.entries(CONTROL_HELP).map(([k, v]) => [k, v[0]])) };
  for (const m of [...state?.mappings ?? [], ...state?.macros ?? []]) if (!ex.CODES.includes(m.position)) mapped[m.position] = A.labelOf(m.position);
  for (const j of ex.JACKS) names[`jack_${j}`] = names[`slot_${j}`] = `Jack ${j}`;
  for (const [j, c] of ex.everyControl(app.extras)) {
    const id = `pad_${j}_${c}`, { name, code } = A.pad(id), job = code && A.labelOf(code);
    names[id] = name;
    if (job) mapped[id] = job;
  }
  return { mapped, names };
}
function keysTab() {
  const { state, source, device, busy } = app, { mapped, names } = jobs();
  const count = Object.keys(mapped).length;              // settings for empty jacks aren't shown, so aren't counted
  const pill = source === "live" ? ["live", "LIVE, USB CABLE"] : source === "sample" ? ["sample", "SAMPLE DATA, NOT YOUR KEYBOARD"]
    : ["", busy ? "WORKING…" : device ? "FOUND, NOT READ YET" : "NOT CONNECTED"];
  const title = state ? (state.profile ? `Profile: ${state.profile}` : "No software profile") : device ? "Retro Keyboard" : "Let's connect your keyboard";
  const sub = busy || (state ? (state.profile ? `${count} custom key${count === 1 ? "" : "s"}${count ? ", marked with purple dots." : "."}`
    : "Make one on the Profiles tab to start changing keys.")
    : supported() ? "Plug in the USB cable, turn the keyboard's left dial to Off, then press Connect." : "This browser can't talk to USB devices.");
  return [h("div", { class: "row top" },
    h("div", { class: "stack tight grow" }, h("span", { class: `pill ${pill[0]}` }, pill[1]), h("h1", {}, title), p(sub, "muted")),
    select("Keyboard colours", Object.entries(LOOKS).map(([k, v]) => [k, v.name]), app.edition, (v) => { app.edition = v; store.set("edition", v); A.render(); }),
    source !== "live" && button(source === "sample" ? "Close sample" : "Try the sample", A.toggleSample, { disabled: busy }),
    supported() && (device ? button("Read again", A.read, { disabled: busy }) : button("Connect", () => A.connect(), { primary: !state, disabled: busy })),
    state && button("Cheat sheet", cheatSheet),
    state && button("Back up", A.saveNow, { primary: true, disabled: busy })),
    !supported() && browserCard(),
    h("div", { class: "board" }, keyboard({ look: look(), extras: app.extras, mapped, names, selected: app.selected, profile: state?.profile, powered: source === "live",
      ...(app.finder.phase === "idle" && { onadd: addExtra, onremove: removeExtra }) },
      (id) => { app.selected = id; A.render(); document.querySelector(`.board [data-id="${id}"]`)?.focus(); })),
    details()];
}

const focusOn = (id) => document.querySelector(`.board [data-id="${id}"]`)?.focus();
function addExtra(jack) {
  let colour = store.get("extra_colour", "match") in ex.COLOURS ? store.get("extra_colour", "match") : "match";
  const list = h("div", { class: "extras" });
  const add = (kind) => { el.close(); app.notice = null; const next = ex.plugIn(app.extras, jack, kind, colour);
    app.selected = `pad_${jack}_${ex.KINDS[kind].controls[0]}`; A.setExtras(next); focusOn(app.selected); };
  const fill = () => list.replaceChildren(...Object.entries(ex.KINDS).filter(([, k]) => !k.homemade).map(([kind, { name, plugs }]) => {
    const next = ex.plugIn(app.extras, jack, kind, colour), fits = Object.keys(app.extras).every((j) => next[j]);
    return h("button", { type: "button", class: "extra", "data-id": `add ${kind}`, disabled: !fits, onclick: () => add(kind) }, extraPicture(kind, colour, look()),
      h("strong", {}, name), h("span", { class: "muted small" }, !fits ? "Needs two empty jacks" : plugs === 2 ? `Uses jacks ${jack} and ${next[jack].second}` : "Uses one jack"));
  }), h("button", { type: "button", class: "extra own", "data-id": "add homemade", onclick: () => { el.close(); homemade(jack); } }, extraPicture("home2", "#76b900", look(), "My buttons"),
    h("span", { class: "stack tight" }, h("strong", {}, "Homemade"), h("span", { class: "muted small" }, "Your own button, with your name and colour"))));
  fill();
  const el = dialog([h("h2", {}, `What's in jack ${jack}?`), list,
    row(select("Colour", Object.entries(ex.COLOURS), colour, (v) => { colour = v; store.set("extra_colour", v); fill(); }), h("span", { class: "spacer" }), button("Cancel", () => el.close()))],
  { label: `Add to jack ${jack}` });
}
/** Adds or edits a button you've made yourself. */
function homemade(jack) {
  const old = app.extras[jack], own = old && ex.KINDS[old.kind].homemade ? old : null;
  let kind = own?.kind ?? "home1", colour = own?.colour ?? "#76b900";
  const shown = h("div", { class: "extra show" }), draw = () => shown.replaceChildren(extraPicture(kind, colour, look(), ex.cleanLabel(name.value) || undefined));
  const name = h("input", { type: "text", maxlength: ex.LABEL_MAX, value: own?.label ?? "", placeholder: "Name, such as Big Red", "aria-label": "Name", oninput: () => draw(), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); done(); } } });
  const done = () => { el.close(); app.notice = null; const next = ex.plugIn(app.extras, jack, kind, colour, "", name.value); app.selected = `pad_${jack}_${ex.KINDS[kind].controls[0]}`; A.setExtras(next); focusOn(app.selected); };
  draw();
  const el = dialog([h("h2", {}, `Homemade button in jack ${jack}`), shown, name,
    row(select("How many buttons", [["home1", "One button"], ["home2", "Two buttons"]], kind, (v) => { kind = v; draw(); }),
      h("label", { class: "check" }, h("input", { type: "color", value: colour, "aria-label": "Colour", oninput: (e) => { colour = e.target.value; draw(); } }), "Colour")),
    p("Use a 3.5 mm stereo plug and simple push switches. One goes between the tip and the sleeve, the second between the ring and the sleeve. Never connect power.", "muted small"),
    row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button(own ? "Save" : "Add", done, { primary: true }))], { label: "Homemade button" });
  name.focus();
}
function removeExtra(jack) {
  const before = app.extras, gone = before[jack];
  app.selected = `slot_${jack}`;
  app.undoExtras = before;
  app.notice = { kind: "good", text: `${ex.extraName(gone)} removed from the picture. Nothing on your keyboard changed.`, action: "extras" };
  A.setExtras(ex.plugIn(before, jack, ""));
  focusOn(app.selected);
}

const browserCard = () => h("section", { class: "card notice" }, h("h2", {}, "You'll need a different browser to connect"),
  p("Web pages can only talk to USB devices in Chrome, Chromium, Edge, Opera and similar browsers on a computer. Firefox and Safari don't allow it. You can still look around with the sample."));

function details() {
  const id = app.selected, position = /^\d+$/.test(id ?? "") ? Number(id) : null, plug = A.pad(id);
  let words = ["Pick a key", "Click a key or plug-in button to see what it does.", ""], act = null;
  const toButtons = () => button("Plug-in buttons", () => A.go("keyboard/buttons"), { primary: true });
  if (CONTROL_HELP[id]) words = CONTROL_HELP[id];
  else if (/^(slot|jack)_/.test(id ?? "")) {
    const holder = ex.owner(app.extras, id.slice(-1));
    words = [`Jack ${id.slice(-1)}`, holder ? `${ex.extraName(app.extras[holder])} plugged in.` : "Nothing plugged in.", ""];
    if (app.finder.phase === "idle") act = holder ? button("Remove it", () => removeExtra(holder)) : button("Add a button", () => addExtra(id.slice(-1)), { primary: true });
  } else if (plug && !plug.code) {
    words = [plug.name, "I don't know which code this button uses yet.", "Find my buttons, on the Plug-in buttons tab, works it out in about a minute."];
    act = toButtons();
  } else if (plug || position !== null) {
    const at = plug?.code ?? position, name = plug?.name ?? POSITIONS[at], now = A.labelOf(at), special = !defaultAction(at);
    const m = app.state?.mappings.find((x) => x.position === at);
    words = [name, !app.state ? "Not read yet." : now ? `Does: ${now}` : special ? "No job yet." : "Its normal job.",
      !app.state || !now ? "" : app.state.macros?.some((x) => x.position === at) ? macroText(at) : m.action ? "" : "The keyboard listed this key but didn't say what it does."];
    if (app.state) act = button("Change action", () => picker(at, name), { primary: true, disabled: app.busy || !app.state.complete });
  }
  return h("section", { class: "card", "aria-live": "polite" }, h("div", { class: "row" }, h("div", { class: "stack tight grow" }, h("h2", {}, words[0]), p(words[1]), words[2] && p(words[2], "muted")), act));
}

// ---- plug-in buttons -----------------------------------------------------
function buttonsTab() {
  const f = app.finder, idle = f.phase === "idle", listening = f.phase === "listening";
  const edit = (jack, part) => { const e = app.extras[jack] ?? { kind: "", colour: "match", second: "" };
    const n = { ...e, ...part }; A.setExtras(ex.plugIn(app.extras, jack, n.kind, n.colour, n.second, n.label)); };
  const pane = h("div", { id: "pane", class: `pane${listening ? " on" : ""}`, tabindex: listening ? 0 : -1, role: "status", "data-id": "pane",
    onkeydown: (e) => { if (!listening || e.repeat || e.key === "Tab") return; e.preventDefault(); A.heard(e.key); },
    onblur: () => { if (app.finder.phase === "listening" && pane.isConnected) pane.textContent = "Paused. Click here to carry on."; },
    onfocus: () => { if (app.finder.phase === "listening") pane.textContent = app.finder.text; } }, f.text);
  return [p("Tell me what's in each jack on the back of the keyboard. They're listed left to right, as you sit at it.", "muted"),
    card(h("div", { class: "jacks" }, ex.JACKS.map((j) => {
      const e = app.extras[j], holder = ex.owner(app.extras, j), found = e && Object.keys(e.codes).length, total = e && ex.KINDS[e.kind].controls.length;
      return h("div", { class: "jack" }, h("h3", {}, `Jack ${j}`),
        select(`What's in jack ${j}`, [["", "Nothing"], ...Object.entries(ex.KINDS).map(([k, v]) => [k, v.name + (v.plugs === 2 ? " (2 plugs)" : "")])], e?.kind ?? "", (kind) => edit(j, { kind }), { disabled: !idle }),
        e && ex.KINDS[e.kind].homemade ? button("Name and colour", () => homemade(j), { id: `homemade ${j}`, disabled: !idle }) : e && e.kind !== "abxy" ? select(`Colour for jack ${j}`, Object.entries(ex.COLOURS), e.colour, (colour) => edit(j, { colour }), { disabled: !idle }) : h("span"),
        e?.second ? select(`Second plug for jack ${j}`, ex.JACKS.filter((k) => k !== j).map((k) => [k, `Second plug: jack ${k}`]), e.second, (second) => edit(j, { second }), { disabled: !idle }) : h("span"),
        h("span", { class: "muted small" }, e ? (found === total ? "Buttons found" : `${found} of ${total} buttons found`) : holder ? `Used by the second plug from jack ${holder}` : ""));
    }))),
    card(h("h2", {}, "Find my buttons"), p("I'll save a backup and give each plug-in button a number for a moment. You press each one when asked, then I put your settings back. You only need to do this when you move a plug.", "muted"),
      pane, !idle && h("progress", { max: f.total, value: listening ? f.total - f.queue.length : null, "aria-label": "Progress" }),
      row(idle && button("Find my buttons", A.startFinder, { primary: true, disabled: !A.canChange() || !Object.keys(app.extras).length }),
        listening && [button("Nothing happens", A.skipButton), button("Stop and put settings back", A.stopFinder)],
        idle && !A.live() && h("span", { class: "muted small" }, "Connect your keyboard first.")))];
}

const macroText = (at) => { const m = app.state.macros.find((x) => x.position === at); return `Presses: ${describeSteps(m.steps)}${m.repeats > 1 ? `. Plays ${m.repeats} times` : ""}.`; };

// ---- profiles ------------------------------------------------------------
function askName(title, value, text, action, then) {
  const problem = h("p", { class: "bad", id: "name-problem", "aria-live": "polite" });
  const input = h("input", { type: "text", value, maxlength: NAME_LIMIT, "aria-label": "Profile name", "aria-describedby": "name-problem", oninput: () => { problem.textContent = ""; },
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); ok(); } } });
  const ok = () => { try { const name = cleanName(input.value); el.close(); then(name); } catch (error) { problem.textContent = error.message; input.focus(); } };
  const el = dialog([h("h2", {}, title), text && p(text, "muted"), input, problem, row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button(action, ok, { primary: true }))], { label: title });
  input.select();
}
const describeKeys = ({ keys, macros = [] }) => {
  const names = Object.fromEntries(ex.everyControl(app.extras).map(([j, c]) => [app.extras[j].codes[c], ex.controlName(j, app.extras[j], c)]));
  return [...keys.map(([position, raw]) => [position, A.opens(raw) ?? decodeAction(Array.from(unhex(raw))).name]), ...macros.map((m) => [m.position, A.macroLabel(m)])]
    .filter(([position]) => !ex.CODES.includes(position) || names[position]).map(([position, job]) => `${names[position] ?? POSITIONS[position]}: ${job}`);
};
const settingCount = (n) => `${n} setting${n === 1 ? "" : "s"}`;

function profilesTab() {
  const saved = store.profiles(), live = A.live(), ready = A.canLoad(), now = live && app.state.complete && app.state.profile !== null ? profileOf(app.state) : null;
  const attempt = (work) => { try { work(); } catch (error) { A.say("bad", error.message); } };
  const taken = (name, id) => saved.some((s) => s.id !== id && s.name === name);
  const save = (profile, done) => attempt(() => { store.saveProfile(profile); A.say("good", done); });
  const match = now && saved.find((s) => s.name === now.name), changed = match && !sameKeys(match, now);
  const saveNew = () => askName("Save as a profile", now.name, "This saves what's on the keyboard now, so you can switch back to it later.", "Save", (name) =>
    taken(name) ? A.say("bad", `You already have a profile called ${name}.`) : save({ ...now, name }, `Saved ${name}.`));
  const load = (s) => {
    const changes = changesTo(app.state, s), lines = describeKeys(s), shown = app.state;
    const el = dialog([h("h2", {}, `Load ${s.name}?`), p(now ? `This replaces ${now.name} on your keyboard. I'll save a backup first.` : "I'll save a backup first."),
      now && !match && p(`${now.name} isn't in your profiles yet. Cancel and save it first if you want to switch back easily.`, "warn"),
      changed && p(`${now.name} has changed since you saved it. Cancel and press Save changes to keep them.`, "warn"),
      lines.length ? h("ul", {}, lines.map((t) => h("li", {}, t))) : p("Every key goes back to normal, and plug-in buttons do nothing.", "muted"),
      row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button("Load", () => el.close("yes"), { primary: true }))],
      { label: `Load ${s.name}?`, onclose: (r) => { if (r === "yes" && app.state === shown) A.putProfile(s, `${s.name} is on your keyboard${changes.length ? ", and checked" : ""}.`); } });
  };
  return [p("Your keyboard holds one profile at a time. Save as many as you like here, and swap them whenever you want.", "muted"),
    card(h("h2", {}, "On your keyboard"), !live ? p("Connect your keyboard to see its profile.", "muted")
      : now ? [h("div", { class: "row" }, h("div", { class: "grow stack tight" }, h("strong", {}, now.name), p(`${settingCount(describeKeys(now).length)}. ${!match ? "Not saved here yet." : changed ? "Changed since you saved it." : "Saved."}`, "muted small")),
          changed ? button("Save changes", () => save({ ...match, keys: now.keys, macros: now.macros }, `Saved your changes to ${now.name}.`), { primary: true }) : !match && button("Save to my profiles", saveNew, { primary: true }),
          button("Rename", () => askName("Rename this profile", now.name, "Changes the name on the keyboard. The keys stay the same.", "Rename", (name) => {
            if (name === now.name) return;
            if (match && taken(name, match.id)) return A.say("bad", `You already have a profile called ${name}.`);
            A.putProfile({ ...now, name }, `Renamed to ${name}.`).then(() => { if (match && A.live() && app.state.profile === name) { store.saveProfile({ ...match, name }); A.render(); } });
          }), { id: "rename live", disabled: !ready }))]
      : [p("There's no software profile yet. Make one to start changing keys.", "muted"),
          row(button("Make a profile", () => askName("Make a profile", "", "Give it a short name.", "Make it", (name) => A.putProfile({ name, keys: [], macros: [] }, `${name} is ready.`)), { primary: true, disabled: !ready }))]),
    card(h("div", { class: "row" }, h("h2", { class: "grow" }, "My profiles"), button("New blank profile", () => askName("New blank profile", "", "Starts with every key doing its normal job.", "Create", (name) =>
        taken(name) ? A.say("bad", `You already have a profile called ${name}.`) : save({ name, keys: [], macros: [] }, `Created ${name}. Load it onto your keyboard to start changing keys.`)))),
      saved.length ? h("div", { class: "backups" }, saved.map((s) => {
        const here = now && s.name === now.name && sameKeys(s, now);
        return h("div", { class: "backup" }, h("div", { class: "grow stack tight" }, h("strong", {}, s.name), p(here ? "On your keyboard now" : settingCount(describeKeys(s).length), here ? "good small" : "muted small")),
          button("Load", () => attempt(() => load(s)), { id: `load ${s.id}`, primary: !here, disabled: !ready || here, "aria-label": `Load ${s.name}` }),
          button("Rename", () => askName(`Rename ${s.name}`, s.name, here ? "This renames your saved copy. Use the Rename button above to change the keyboard's too." : "", "Rename", (name) =>
            taken(name, s.id) ? A.say("bad", `You already have a profile called ${name}.`) : save({ ...s, name }, `Renamed to ${name}.`)), { id: `rename ${s.id}`, "aria-label": `Rename ${s.name}` }),
          button("Copy", () => askName(`Copy ${s.name}`, "", "Give the copy its own name.", "Copy", (name) => taken(name) ? A.say("bad", `You already have a profile called ${name}.`) : save({ name, keys: s.keys, macros: s.macros }, `Copied to ${name}.`)), { id: `copy ${s.id}`, "aria-label": `Copy ${s.name}` }),
          button("Delete", () => { const el = dialog([h("h2", {}, `Delete ${s.name}?`), p("This removes your saved copy. It doesn't change the keyboard, and it can't be undone."),
            row(h("span", { class: "spacer" }), button("Keep it", () => el.close()), button("Delete", () => el.close("yes")))], { label: `Delete ${s.name}?`, onclose: (r) => { if (r === "yes") { store.removeProfile(s.id); A.say("good", `Deleted ${s.name}.`); } } }); }, { id: `delete ${s.id}`, "aria-label": `Delete ${s.name}` }));
      })) : p("None saved yet.", "muted"))];
}

// ---- cheat sheet ---------------------------------------------------------
function cheatSheet() {
  const { state } = app, { mapped, names } = jobs(), jacks = Object.entries(app.extras);
  const order = (id) => (/^pad_/.test(id) ? 1000 + ex.JACKS.indexOf(id[4]) : Number(id));
  const lines = Object.entries(mapped).sort((a, b) => order(a[0]) - order(b[0]));
  const problem = p("", "bad");
  const el = dialog([h("div", { class: "row no-print" }, h("h2", { class: "grow" }, "Cheat sheet"), button("Close", () => el.close()),
    desktop?.savePdf && button("Save as PDF", async () => { try { const file = await desktop.savePdf(); problem.className = "good"; problem.textContent = file && `Saved ${file}.`; } catch (error) { problem.className = "bad"; problem.textContent = `I couldn't save it. ${error.message}`; } }),
    button("Print", () => print(), { primary: true })), h("div", { class: "no-print" }, problem),
  h("div", { class: "paper" }, h("h1", {}, state.profile || "My keyboard"), h("div", { class: "board" }, keyboard({ look: look(), extras: app.extras, mapped, names, selected: null, profile: state.profile, powered: true }, () => {})),
    lines.length ? h("dl", {}, lines.map(([id, job]) => h("div", {}, h("dt", {}, names[id]), h("dd", {}, job)))) : p("No custom keys yet."),
    p(`${app.source === "sample" ? "Sample data. " : ""}Made with 8BitRedo.${jacks.length ? "" : " Nothing is plugged into the jacks."}`, "small"))], { label: "Cheat sheet" });
  el.classList.add("sheet");
  for (const part of el.querySelectorAll(".paper [tabindex]")) { part.removeAttribute("tabindex"); part.setAttribute("role", "img"); }
}

// ---- backups -------------------------------------------------------------
async function restore(body) {
  try {
    const { profile, changes, rename, macros } = await A.planRestore(body);
    if (!changes.length && !rename && !macros.remove.length && !macros.add.length) { store.set("finder_backup", ""); return A.say("good", "Your keyboard already matches this backup."); }
    const names = Object.fromEntries(ex.everyControl(app.extras).map(([j, c]) => [app.extras[j].codes[c], ex.controlName(j, app.extras[j], c)]));
    const shown = app.state;
    const el = dialog([h("h2", {}, "Restore this backup?"), p("I'll save a new backup first, then change:"),
      h("ul", {}, rename && h("li", {}, `Profile name: ${profile.name}`), changes.map((c) => h("li", {}, `${names[c.position] ?? POSITIONS[c.position]}: ${c.label}`)),
        macros.remove.filter((m) => !macros.add.some((n) => n.position === m.position)).map((m) => h("li", {}, `${names[m.position] ?? POSITIONS[m.position]}: ${A.macroLabel(m)} removed`)), macros.add.map((m) => h("li", {}, `${names[m.position] ?? POSITIONS[m.position]}: ${A.macroLabel(m)}`))),
      row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button("Restore", () => el.close("yes"), { primary: true }))],
      { label: "Restore this backup?", onclose: (r) => { if (r === "yes" && app.state === shown) A.putProfile(profile, "Done and checked. Your backup is restored."); } });
  } catch (error) { A.say("bad", error.message); }
}

function backupsTab() {
  const all = store.backups();
  const open = h("input", { type: "file", accept: ".json,application/json", class: "sr", id: "open-backup", onchange: async () => {
    try {
      const file = open.files[0];
      if (!file) return;
      if (file.size > 5e6) throw new Error("That file is too big to be a backup.");
      let body;
      try { body = JSON.parse(await file.text()); } catch { throw new Error("That file isn't a backup."); }
      A.say("good", `Added and checked: ${await store.saveBackup(body)}`);
    } catch (error) { A.say("bad", error.message); }
  } });
  return [p(desktop ? "The app keeps your backups, and saves one before every change. Download copies of any you'd hate to lose." : "Backups are kept in this browser, and one is saved before every change. Download copies of any you'd hate to lose, because clearing your browser's data removes them.", "muted"),
    h("div", { class: "two" }, card(h("h2", {}, "What's saved"), h("ul", {}, COVERS.map((t) => h("li", {}, t)))), card(h("h2", {}, "What isn't"), h("ul", {}, NOT_COVERED.map((t) => h("li", {}, t))))),
    card(h("div", { class: "row" }, h("h2", { class: "grow" }, "Your backups"), open, h("label", { for: "open-backup", class: "button" }, "Open a backup file")),
      all.length ? h("div", { class: "backups" }, all.map((b) => {
        const when = new Date(b.created).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium" }), id = b.sha256.slice(0, 8);
        const parts = (b.mappings ?? []).length;
        return h("div", { class: "backup" }, h("div", { class: "grow stack tight" }, h("strong", {}, `${b.source === "sample" ? "Sample: " : ""}${b.profile ?? "No profile"}, ${when}`),
          p(`${parts} setting${parts === 1 ? "" : "s"}${b.macros?.length ? `, ${b.macros.length} macro${b.macros.length === 1 ? "" : "s"}` : ""}${b.complete ? "" : ", partial"}`, "muted small")),
          button("Check", async () => { try { await verify(b); A.say("good", `${fileName(b)} is intact.`); } catch (e) { A.say("bad", e.message); } }, { id: `check ${id}` }),
          button("Download", () => download(fileName(b), JSON.stringify(b, null, 2) + "\n"), { id: `download ${id}` }),
          button("Restore", () => restore(b), { id: `restore ${id}`, disabled: app.busy }),
          button("Delete", () => { const el = dialog([h("h2", {}, "Delete this backup?"), p(`${fileName(b)} will be removed from this browser. This can't be undone.`),
            row(h("span", { class: "spacer" }), button("Keep it", () => el.close()), button("Delete", () => el.close("yes")))],
            { label: "Delete this backup?", onclose: (r) => { if (r === "yes") { store.removeBackup(b.sha256); A.render(); } } }); }, { id: `delete ${id}` }));
      })) : p("None yet. Press Back up on the Keys tab.", "muted"))];
}

// ---- firmware ------------------------------------------------------------
const firmwareTab = () => [p("Firmware is the software inside the keyboard itself.", "muted"),
  card(h("h2", {}, "We don't update firmware here, on purpose"),
    p("A failed update can stop a device working. To check for a new version or install one, use 8BitDo's own software on a Windows PC and follow their instructions."),
    row(link("https://support.8bitdo.com/ultimate/retro-mechanical-keyboard.html", "8BitDo keyboard software"), link("https://support.8bitdo.com/firmware-updater.html", "8BitDo Firmware Updater"))),
  desktop ? card(h("h2", {}, "Versions"), p(app.system.keyboard ? `Your keyboard: ${app.system.keyboard} (from its USB details)` : "Press Check to see your keyboard's version and what 8BitDo has listed."),
    app.system.firmwareText && p(app.system.firmwareText), (app.system.firmware ?? []).map((r) => h("div", { class: "stack tight" }, h("strong", {}, `${r.product}: ${r.version}${r.date ? `, ${r.date}` : ""}`),
      app.system.keyboard && /retro/i.test(r.product) && !/108|68|87|numpad/i.test(r.product) && r.number > Number(app.system.keyboard) && p("This looks newer than yours. Use 8BitDo's software to install it.", "warn"), r.notes && p(r.notes, "muted small"))),
    row(button("Check for new firmware", A.checkFirmware, { primary: true })), p("This asks 8BitDo's server for its public list and sends nothing about you. The connection isn't encrypted, so confirm the version in their software.", "muted small"))
  : card(h("h2", {}, "Which version do I have?"), p("Browsers don't tell web pages that. 8BitDo's software shows it, and so does the 8BitRedo desktop app."))];

// ---- devices -------------------------------------------------------------
const STATUS = { verified: ["Works, tested by us", "good"], reported: ["Reported by others, untested", "soon"], planned: ["Not yet", "muted"] };
const stage = (m) => Object.entries(m.ours).some(([k, v]) => v === "verified" && k !== "Detect") ? ["Works in 8BitRedo", "good", 0]
  : m.key === NEXT ? ["Being tested", "soon", 1] : Object.keys(m.ours).some((k) => k !== "Detect") ? ["Others have made a start", "soon", 2] : ["Not supported yet", "muted", 3];
const official = (m) => m.official.length ? `${SOFTWARE[m.software]}: ${m.official.join(", ").toLowerCase()}.` : `${SOFTWARE[m.software]} only updates its firmware.`;
const deviceArt = (m) => drawing(m, m.key === A.KEYBOARD ? look() : padColour());

function reportLink(name, plugged) {
  const full = JSON.stringify(report(plugged), null, 1), small = JSON.stringify(report(plugged)), fits = [full, small].find((t) => encodeURIComponent(t).length < 5500);
  const body = `**Device:** ${name}\n**How it was connected:** ${[...new Set(plugged.map((d) => describe(d).connection))].join(", ")}\n**8BitRedo:** ${A.VERSION}\n\n**What would you like to change on it?**\n\n\n**Details from the app:**\n${fits ? `\`\`\`json\n${fits}\n\`\`\`` : "(Press Copy details in the app, then paste them here.)"}\n`;
  return `https://github.com/YokaiKatana/8BitRedo/issues/new?${new URLSearchParams({ title: `Add support: ${name}`, body })}`;
}

function devicePage(key) {
  const m = MODELS.find((x) => x.key === key), plugged = app.others.filter((d) => describe(d).key === key);
  if (!m && !plugged.length) return [h("h1", {}, "That device isn't connected"), row(button("All devices", () => A.go("all")))];
  const parts = (table) => h("div", { class: "progress" }, Object.entries(table).flatMap(([what, status]) => [h("span", {}, what), h("span", { class: STATUS[status][1] }, STATUS[status][0])]));
  const about = [h("div", { class: "stack tight" }, h("h1", {}, m?.name ?? describe(plugged[0]).name),
    p(plugged.length ? `Connected: ${[...new Set(plugged.map((d) => describe(d).connection))].join(", ")}` : "Not connected.", "muted")), notice(),
    m && card(h("div", { class: "row top" }, deviceArt(m), h("div", { class: "stack grow" }, h("h2", { class: stage(m)[1] }, stage(m)[0]), m.note && p(m.note), p(`In 8BitDo's app. ${official(m)}`, "muted"),
      m.key === NEXT && h("p", { class: "muted" }, "Our support is built on ", link("https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux", "Miguel Sanz's research"), "."))),
      !plugged.length && row(supported() && button("Connect", A.connectAny, { primary: true }),
        button("Remove from my devices", () => A.keepDevice(key, false)))),
    m && Object.keys(m.ours).length && card(h("h2", {}, "Progress in 8BitRedo"), h("div", { class: "two" }, parts(m.connections), parts(m.ours))),
    plugged.length && card(h("h2", {}, "What I can see"), plugged.map((d) => p(`${d.productName || "No name given"}, USB ID ${describe(d).id}`)),
      p("These details describe how the device connects. They don't include a serial number, and nothing was sent to it.", "muted"),
      ...(key === NEXT ? [] : [p("Want it supported? This opens a filled-in report on GitHub. Nothing is shared until you read it and press Create there.", "muted")]),
      row(key !== NEXT && h("a", { class: "button primary", href: reportLink(m?.name ?? describe(plugged[0]).name, plugged), target: "_blank", rel: "noopener noreferrer" }, "Help add this device"), copyButton(JSON.stringify(report(plugged), null, 1), "Copy details")))];
  return key === NEXT ? controllerPage(about, { notice, allowButton, linuxSetup }) : about;
}

function allDevices() {
  const grid = h("div", { class: "devices" }), count = p("", "muted");
  const filter = app.filter ??= { text: "", category: "", firmware: false };
  const fill = () => {
    const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean), phrase = words.join(" "), mine = A.myDevices();
    const found = MODELS.filter((m) => (filter.firmware || m.official.length) && (!filter.category || m.category === filter.category)
      && words.every((w) => `${m.name} ${m.category}`.toLowerCase().includes(w)))
      .sort((a, b) => !a.name.toLowerCase().includes(phrase) - !b.name.toLowerCase().includes(phrase) || stage(a)[2] - stage(b)[2]);
    count.textContent = found.length ? `${found.length} device${found.length === 1 ? "" : "s"}` : "Nothing matches. Try fewer words, or include firmware-only devices.";
    grid.replaceChildren(...found.map((m) => h("section", { class: "card device" }, deviceArt(m), h("h2", {}, m.name), p(stage(m)[0], stage(m)[1]), p(official(m), "muted small"),
      mine.includes(m.key) ? button("Open", () => A.go(m.key === A.KEYBOARD ? "keyboard/keys" : `device/${m.key}`), { id: `open ${m.key}`, "aria-label": `Open ${m.name}` })
        : button("Add to my devices", () => A.keepDevice(m.key, true), { id: `add ${m.key}`, "aria-label": `Add ${m.name} to my devices` }))));
  };
  const box = h("input", { type: "checkbox", id: "firmware-only", checked: filter.firmware, onchange: () => { filter.firmware = box.checked; fill(); } });
  const search = h("input", { type: "search", placeholder: "Search devices", "aria-label": "Search devices", "data-id": "search", value: filter.text, oninput: () => { filter.text = search.value; fill(); } });
  fill();
  return [h("div", { class: "stack tight" }, h("h1", {}, "All devices"), p("Everything 8BitDo's own apps can customise, and how far we've got with it.", "muted")),
    row(search, select("Type of device", [["", "Every type"], ...CATEGORIES.map((c) => [c, c])], filter.category, (v) => { filter.category = v; fill(); }),
      h("label", { for: "firmware-only", class: "row" }, box, "Include firmware-only devices")), count, grid];
}

// ---- settings and first run ----------------------------------------------
const COMMAND = 'sh "$(xdg-user-dir DOWNLOAD)/8bitredo-setup.sh"';
const linuxSteps = () => h("ol", {}, h("li", {}, h("div", { class: "stack" }, "Download the setup file.", row(h("a", { class: "button primary", href: "linux/8bitredo-setup.sh", download: "8bitredo-setup.sh" }, "Download setup file")))),
  h("li", {}, h("div", { class: "stack" }, "Paste this into a terminal and enter your password when it asks.", row(h("pre", {}, COMMAND), copyButton(COMMAND)))),
  h("li", {}, "Come back here and connect your keyboard."));
const linuxWhy = () => p("Linux normally blocks apps and browsers from changing device settings. This adds one small file that allows it for whoever is sitting at this computer. It covers the Retro Keyboard's settings connection, not its typing, and the Ultimate 2 Wireless controller.", "muted small");

function linuxSetup() {
  const el = dialog([h("h2", {}, "One-off Linux setup"), linuxSteps(), linuxWhy(),
    row(h("span", { class: "spacer" }), button("Close", () => el.close()), button("Connect my keyboard", () => { el.close(); A.connect(); }, { primary: true }))], { label: "One-off Linux setup" });
}

function allowButton(done) {
  const b = button("Set up permission", async () => {
    b.disabled = true; b.textContent = "Waiting for your password…";
    const problem = await A.allow();
    if (problem) { b.disabled = false; b.textContent = "Set up permission"; if (done) done(problem); else A.say("bad", problem, "linux"); } else done?.("");
  }, { primary: true });
  return b;
}

const installed = () => matchMedia("(display-mode: standalone)").matches;
function settings() {
  return [h("h1", {}, "Settings"), notice(),
    desktop ? card(h("h2", {}, "Updates"), app.system.updateText && h("p", { class: app.system.updateGood ? "good" : "", role: "status" }, app.system.updateText), row(button(app.system.checking ? "Checking…" : "Check for updates", () => A.checkUpdate(), { id: "check updates", primary: !app.system.update?.isNew, disabled: app.system.checking }),
      app.system.update?.isNew && h("a", { class: "button primary", href: app.system.update.page, target: "_blank", rel: "noopener noreferrer" }, "Get the new version")))
    : card(h("h2", {}, "Install as an app"), installed() ? p("You're using the installed app.", "good")
      : [p("Gives 8BitRedo its own icon and window. It still updates itself, and opens without internet.", "muted"),
        app.install ? row(button("Install 8BitRedo", A.installApp, { primary: true }))
          : p(supported() ? "Look for an install icon in your browser's address bar, or an Install option in its menu." : "This needs Chrome, Chromium, Edge or a similar browser.")]),
    A.isLinux && desktop && card(h("h2", {}, "Permission to use your devices"), app.system.ready ? p("All set.", "good") : [p("Needs setting up, or updating for this version.", "warn"), row(allowButton())], linuxWhy()),
    A.isLinux && !desktop && card(h("h2", {}, "Linux setup"), linuxSteps(), linuxWhy(), p('To undo it, run the same command with --remove on the end.', "muted small")),
    app.launch.works && card(h("h2", {}, "Buttons that open things"), ...(Object.values(app.launch.slots).some(Boolean) ? [h("div", { class: "backups" }, Object.entries(app.launch.slots).filter(([, t]) => t).map(([slot, t]) => {
      const inUse = app.state?.mappings.some((x) => x.action?.raw === hex(A.spareAction(slot)));
      return h("div", { class: "backup" }, h("div", { class: "grow stack tight" }, h("strong", {}, `Open ${t.name}`), p(`Uses the spare key ${slot}${inUse ? ". A button on your keyboard uses it, so change that first." : ""}`, "muted small")), button("Remove", () => A.removeOpener(slot), { id: `forget ${slot}`, disabled: inUse, "aria-label": `Remove Open ${t.name}` }));
    }))] : [p("None yet. Click a key or button on the Keys tab, press Change action, then choose Open something.", "muted")])),
    card(h("h2", {}, "Welcome tour"), row(button("Show it again", () => firstRun(() => {})))),
    card(h("h2", {}, "About"), p(`8BitRedo ${A.VERSION}. A community project for 8BitDo owners. It isn't made or endorsed by 8BitDo, and it never updates firmware.`),
      p(desktop ? "Your settings, profiles and backups stay on this computer. It only goes online to check for updates or firmware." : "Your settings, profiles and backups stay in this browser. Nothing is sent anywhere.", "muted"))];
}

export function firstRun(done) {
  const steps = [
    () => ["Welcome to 8BitRedo", supported() ? p(`Change what the keys and plug-in buttons on your 8BitDo keyboard do${desktop ? "." : ", right here in your browser."} A backup is saved before every change.`) : browserCard()],
    A.isLinux && desktop && !app.system.ready && (() => { const problem = p("", "bad"); return ["One-off setup", p("Linux needs your permission before the app can use your keyboard. Press the button and enter your password. You only do this once."),
      row(allowButton((text) => { problem.textContent = text; if (!text) next(); })), problem, linuxWhy()]; }),
    A.isLinux && !desktop && supported() && (() => ["One-off Linux setup", p("Linux needs your permission first. If you've already done this, skip it."), linuxSteps(), linuxWhy()]),
    !desktop && supported() && !installed() && (() => ["Make it an app", p("You can install 8BitRedo so it has its own icon and window. It's optional."),
      app.install ? row(button("Install 8BitRedo", A.installApp, { primary: true })) : p("Look for an install icon in your browser's address bar, or an Install option in its menu.", "muted")]),
    () => ["You're all set", p(`Plug in the USB cable, turn the keyboard's left dial to Off, and connect it. You'll find ${desktop ? "permission, updates" : "the Linux setup, the install option"} and this tour again in Settings.`)],
  ].filter(Boolean);
  let at = 0;
  const next = () => { at++; show(); };
  const body = h("div", { class: "stack" });
  const el = dialog([body], { label: "Welcome", onclose: done });
  const show = () => {
    const [title, ...rest] = steps[at](), last = at === steps.length - 1;
    const forward = button(last ? (supported() ? "Connect my keyboard" : "Look around") : "Next", () => { if (!last) { at++; show(); } else { el.close(); if (supported()) A.connect(); } }, { primary: true });
    body.replaceChildren(p(`Step ${at + 1} of ${steps.length}`, "muted small"), h("h2", {}, title), ...rest,
      row(!last && button("Skip the tour", () => el.close()), last && supported() && button("Not now", () => el.close()), h("span", { class: "spacer" }), at > 0 && button("Back", () => { at--; show(); }), forward));
    forward.focus();
  };
  show();
}
