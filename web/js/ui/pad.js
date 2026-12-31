// The Ultimate 2 Wireless page. Edits are kept as a draft until you review and save them.
import * as store from "../core/store.js";
import * as u from "../core/ultimate2.js";
import { DeviceError } from "../core/protocol.js";
import * as hid from "../core/webhid.js";
import * as A from "./app.js";
import { endCapture, startCapture, tripleTap } from "./capture.js";
import { button, dialog, download, h, s, select } from "./dom.js";
import { SIGNALS, pickPad, readPad, sources } from "../core/padtest.js";
import { secret } from "../core/secret.js";
import { ULTIMATE, controllerLook, cross, knob, lit, shaded, shell, stickCap, stickWell, tint, trim } from "./pictures.js";
import { VERSION, app, desktop, isLinux } from "./state.js";

const HERE = "ultimate-2-wireless";
const me = { device: null, state: null, draft: null, theme: null, slot: 0, picked: null, busy: "", tried: false, notice: null };
const p = (text, cls) => h("p", { class: cls }, text);
const card = (...children) => h("section", { class: "card" }, children);
const row = (...children) => h("div", { class: "row" }, children);
const here = () => A.route()[0] === "device" && A.route()[1] === HERE;
const say = (kind, text, action) => { me.notice = text ? { kind, text, action } : null; document.getElementById("live").textContent = text ?? ""; A.render(); };
const waiting = () => me.state && (!u.sameSettings(me.draft, me.state.block) || me.theme !== me.state.theme);

// ---- talking to it -------------------------------------------------------
export function found(device) {
  if (device && !store.get("my_devices", ["retro-keyboard"]).includes(HERE)) store.set("my_devices", [...store.get("my_devices", ["retro-keyboard"]), HERE]);      // so it stays in the menu for Bluetooth
  if (device === me.device) return;
  Object.assign(me, { device, state: null, draft: null, theme: null, tried: false, notice: null });
  opened();
}
/** Reads the controller the first time its page is shown. */
export function opened(again = false) {
  if (!(here() && A.route()[2] === "lights")) stopLive();
  if (!(here() && A.route()[2] === "test")) stopTest();
  if (again) me.tried = false;
  if (here() && me.device && !me.state && !me.tried && !me.busy) read();
}

async function talk(label, work) {
  if (me.busy || !me.device) return null;
  Object.assign(me, { busy: label, notice: null, tried: true });
  A.render();
  const resume = live.on;
  await stopLive();
  live.again = resume;
  // The controller only answers while something listens to its buttons.
  const listen = setInterval(() => navigator.getGamepads?.(), 16);
  try {
    await desktop?.holdController?.();
    return await hid.withController(me.device, (t) => work(new u.Ultimate2(t)));
  } finally {
    clearInterval(listen);
    desktop?.releaseController?.().catch(() => {});
    me.busy = "";
  }
}
function use(state) {
  Object.assign(me, { state, draft: state.block, theme: state.theme });
}
const trouble = (error, after = "") => {
  if (error.denied && isLinux) return say("warn", "Linux needs your permission before the app can use the controller. This version adds the wireless receiver, so it asks once more.", "linux");
  if (!(error instanceof DeviceError)) console.error(error);
  say("bad", `${error instanceof DeviceError ? error.message : `Something unexpected went wrong: ${error.message}`}${after}`);
};
async function read() {
  try {
    const state = await talk("Reading your controller…", (c) => c.read());
    if (!state) return;
    use(state);
    const active = u.activeProfile(state.block);
    if (active !== null) me.slot = active;
    A.render();
  } catch (error) {
    Object.assign(me, { state: null, draft: null });
    trouble(error, " Make sure it's switched on and in Xbox (X) mode. If it still won't answer, unplug the cable and plug it back in.");
  }
}
const backUp = async (state) => store.saveBackup(await u.buildBackup(state, { usb_id: hid.usbId(me.device) }, VERSION), u.verifyBackup);

async function save() {
  const wanted = { block: me.draft, theme: me.theme === me.state.theme ? null : me.theme }, seen = me.state;
  let backedUp = false;
  app.writing = true;
  try {
    const state = await talk("Saving to your controller. Leave it connected…", (c) => c.save(wanted, seen, async (now) => { await backUp(now); backedUp = true; }));
    if (!state) return;
    use(state);
    say("good", "Saved to your controller and checked.");
    if (live.again) startLive();
  } catch (error) {
    if (backedUp) Object.assign(me, { state: null, draft: null });
    trouble(error, backedUp ? " A backup from just before is on the Backups tab. Press Read again to see what the controller has now." : " Nothing was changed.");
  } finally { app.writing = false; }
}
const change = (what, value, index) => {
  try { me.draft = u.edit(me.draft, me.slot, what, value, index); me.notice = null; A.render(); kick(); } catch (error) { say("warn", error.message); }
};
/** While a colour or slider is still moving: no redraw, or the colour box would close. */
const sliding = (what, value, index) => { try { me.draft = u.edit(me.draft, me.slot, what, value, index); kick(); } catch { /* the finished value is checked */ } };

// ---- live lights ---------------------------------------------------------
const live = { on: false, again: false, stop: false, wake: null, done: null };
const kick = () => live.wake?.();
export function stopLive() {
  if (!live.done) return Promise.resolve();
  live.stop = true;
  kick();
  return live.done;
}
async function startLive() {
  if (live.done || me.busy || !me.state) return;
  const start = me.state, slot = me.slot, device = me.device;
  Object.assign(live, { on: true, stop: false });
  A.render();
  const listen = setInterval(() => navigator.getGamepads?.(), 16), hold = setInterval(() => desktop?.holdController?.().catch(() => {}), 30000);
  let trouble_ = null;
  live.done = (async () => {
    try {
      await desktop?.holdController?.();
      await hid.withController(device, async (t) => {
        const c = new u.Ultimate2(t), now = await c.read();
        if (!u.sameSettings(now.block, start.block) || now.theme !== start.theme) throw new DeviceError("The controller's settings changed since you looked. Read it again first.");
        await backUp(now);
        let shown = { block: start.block, theme: start.theme };
        const touched = new Set([start.theme]);
        try {
          while (!live.stop) {
            const want = { block: me.draft, theme: me.theme };
            if (want.theme in u.THEMES && !u.sameLights(want, shown, slot)) { touched.add(want.theme); shown = want; await c.showLights(slot, want); continue; }
            await new Promise((done) => { live.wake = done; if (live.stop || !u.sameLights({ block: me.draft, theme: me.theme }, shown, slot)) done(); });
          }
        } finally {
          // Put the stored colours back, finishing on the stored style.
          for (const theme of [...touched].filter((x) => x !== start.theme && x in u.THEMES)) await c.showLights(slot, { block: start.block, theme });
          if (start.theme in u.THEMES) await c.showLights(slot, { block: start.block, theme: start.theme });
        }
      });
    } catch (error) { trouble_ = error; }
    clearInterval(listen); clearInterval(hold);
    desktop?.releaseController?.().catch(() => {});
    Object.assign(live, { on: false, wake: null, done: null });
    if (trouble_ && me.device === device) trouble(trouble_, " Live lights are off. Switch the controller off and on to bring back its stored colours."); else A.render();
  })();
  return live.done;
}

function review() {
  const shown = me.state, draft = me.draft, lines = u.differences(me.state.block, me.draft);
  if (me.theme !== me.state.theme) lines.push(`Lighting style: ${u.THEMES[me.theme]}`);
  if (!lines.length) lines.push("Settings this app doesn't show, such as motion");
  const el = dialog([h("h2", {}, "Save to your controller?"), h("ul", {}, lines.map((t) => h("li", {}, t))),
    p("I'll save a backup first, then read everything back to check. Leave the controller connected.", "muted"),
    row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button("Save", () => el.close("yes"), { primary: true }))],
  { label: "Save to your controller?", onclose: (r) => { if (r === "yes" && me.state === shown && me.draft === draft) save(); } });
}
function nameIt(title, value, action, then) {
  const problem = h("p", { class: "bad", "aria-live": "polite" });
  const ok = () => { try { then(input.value); el.close(); me.notice = null; A.render(); } catch (error) { problem.textContent = error.message; input.focus(); } };
  const input = h("input", { type: "text", value, maxlength: 16, "aria-label": "Profile name", onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); ok(); } } });
  const el = dialog([h("h2", {}, title), input, problem, row(h("span", { class: "spacer" }), button("Cancel", () => el.close()), button(action, ok, { primary: true }))], { label: title });
  input.select();
}

function copyTo() {
  const from = me.slot, name = (i) => { const x = u.profile(me.draft, i); return `Profile ${i + 1}${x.on ? `: ${x.name || "no name"}` : ""}`; };
  const go = (to) => { el.close(); try { me.draft = u.copyProfile(me.draft, from, to); me.slot = to; stopLive(); say("good", `Copied to profile ${to + 1}. Change anything you like, then press Review and save.`); } catch (error) { say("warn", error.message); } };
  const el = dialog([h("h2", {}, `Copy ${name(from)} to…`), [0, 1, 2].filter((i) => i !== from).map((i) => h("div", { class: "row" }, h("span", { class: "grow" }, name(i)), h("span", { class: "muted small" }, u.profile(me.draft, i).on ? "Its settings will be replaced" : "Not set up yet"), button("Copy here", () => go(i), { id: `copy to ${i}`, "aria-label": `Copy to profile ${i + 1}` }))),
    p("Nothing changes on the controller until you save. Macro recordings aren't copied.", "muted small"), row(h("span", { class: "spacer" }), button("Cancel", () => el.close()))], { label: "Copy this profile" });
}

// ---- the picture ---------------------------------------------------------
const BODIES = { lime: ["Lime green"], purple: ["Purple"], black: ["Black"], white: ["White"] };
export const padColour = () => (store.get("pad_colour", "lime") in BODIES ? store.get("pad_colour", "lime") : "lime");
const FACE = { A: "#469A3E", B: "#CF3F3A", X: "#3A74C6", Y: "#D9A520" };
const at = (x, y, r) => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, r });
const box = (x, y, w, hgt, r, d) => ({ x, y, w, h: hgt, r, d });
const RIGHT = { T: "M105.5 9.4V3Q105.5 .6 108 .6H116C124.6 .6 130 5 132 11.6Q132.8 14.4 130 13C126 10.8 122 9.4 117 9.4Z", B: "M103.5 22V13Q103.5 11 105.5 11H117C126 11 131.4 15.4 134 24L134 35L124 32Z", 4: "M91.5 22V13.4Q91.5 11 94 11H99.8Q102.2 11 102.2 13.4V22Z" };
const flip = (d) => d.replace(/([MLHQC])([^A-Z]*)/g, (_, k, n) => k + n.trim().split(/[\s,]+/).map((v, i) => (k === "H" || i % 2 === 0 ? +(168 - v).toFixed(2) : v)).join(" "));
const SPOTS = { RT: box(105.5, 0.6, 25, 9, 2, RIGHT.T), LT: box(37.5, 0.6, 25, 9, 2, flip(RIGHT.T)), RB: box(103.5, 11, 26, 8.6, 2, RIGHT.B), LB: box(38.5, 11, 26, 8.6, 2, flip(RIGHT.B)), R4: box(91.5, 11, 10.7, 9, 2, RIGHT[4]), L4: box(65.8, 11, 10.7, 9, 2, flip(RIGHT[4])),
  L3: at(55, 36, 8), R3: at(100.5, 54, 8), Up: box(65, 45.4, 6, 5.6, 1), Down: box(65, 57, 6, 5.6, 1), Left: box(59.4, 51, 5.6, 6, 1), Right: box(71, 51, 5.6, 6, 1),
  Y: at(114, 28.6, 4), X: at(106.6, 36, 4), B: at(121.4, 36, 4), A: at(114, 43.4, 4), Select: at(73, 28.5, 2.6), Home: at(84, 28, 3.8), Start: at(95, 28.5, 2.6), Star: at(91.5, 38.5, 2.6),
  PL: box(63, 81, 18, 8.4, 3.4), PR: box(87, 81, 18, 8.4, 3.4) };
const TEXT = { Select: "−", Start: "+", Star: "★", Home: "⌂" };
const lights = (prof) => (me.theme === 5 ? null : me.theme === 3 ? prof.spin[0] : me.theme === 4 ? prof.mine[0] : prof.glow[0]);
function picture(prof, onpick = pick) {
  const tone = padColour(), { body, o } = controllerLook(tone), dark = tone === "white", ringColour = tone === "lime" ? "#3B1670" : "#76B900", quiet = tint(body, dark ? -0.2 : tone === "lime" ? -0.24 : 0.16), ink = dark ? "#1B1A20" : "#fff";
  const shape = (b, more) => (b.d ? s("path", { d: b.d, ...more }) : s("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: b.r, ...more }));
  const word = (b, text, size) => s("text", { x: b.x + b.w / 2, y: b.y + b.h / 2 + size * 0.36, "font-size": size, "text-anchor": "middle", fill: ink }, text);
  const look = (name, b) => {
    const x = b.x + b.w / 2, y = b.y + b.h / 2;
    if (/^[LR]3$/.test(name)) return [stickWell(x, y, lights(prof)), s("g", { class: "cap" }, stickCap(x, y, o.cap))];
    if (/^(Up|Down|Left|Right)$/.test(name)) return shape(b, { class: "arm", fill: "#fff" });
    if (FACE[name]) return knob(x, y, b.r, Array.isArray(o.face) ? FACE[name] : o.face, name, o.ink);
    if (TEXT[name]) return knob(x, y, b.r, quiet, TEXT[name], ink);
    return [shape(b, { fill: lit(name === "LT" || name === "RT" ? tint(quiet, -0.12) : quiet, 0.22, -0.25), ...trim(quiet), "stroke-width": 0.45 }), word(b, name, b.w > 12 ? 4 : 3.6)];
  };
  const spot = (name) => {
    const b = SPOTS[name], job = prof.buttons[name], changed = job !== u.NORMAL[name], label = `${u.BUTTON_NAMES[name]}: ${u.functionName(job)}`;
    return s("g", { role: "button", tabindex: 0, "data-id": `pad ${name}`, "aria-label": label, class: onpick === pick && me.picked === name && "selected",
      onclick: () => onpick(name), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onpick(name); } } },
    s("title", {}, label), look(name, b),
    s("g", { class: "ring", fill: "none" }, shape(b.d ? b : { ...b, x: b.x - 0.7, y: b.y - 0.7, w: b.w + 1.4, h: b.h + 1.4, r: b.r + 0.7 }, { stroke: tone === "lime" && (b.d || /^P/.test(name)) ? "#fff" : ringColour, "stroke-width": tone === "lime" ? 1.5 : 1.2, "stroke-linejoin": "round" })),
    changed && s("circle", { cx: b.x + b.w - 0.4, cy: b.y + 0.8, r: 1.7, fill: "#9A66E0", stroke: "#fff", "stroke-width": 0.5 }));
  };
  return h("div", { class: "board pad" }, s("svg", { viewBox: "14 -3 140 100", role: "group", "aria-label": "Your controller" }, shaded(() => [
    ["LT", "RT", "LB", "RB", "L4", "R4"].map(spot), shell(ULTIMATE, body), cross(68, 54, o.pad ?? "#2C2C31", 8.6, 3), [47, 50.2, 53.4].map((y) => s("circle", { cx: 84, cy: y, r: 0.6, fill: tint(body, dark ? -0.4 : 0.35) })),
    ["L3", "R3", "Up", "Left", "Down", "Right", "Y", "X", "B", "A", "Select", "Home", "Start", "Star"].map(spot),
    s("text", { x: 84, y: 78, "font-size": 3.2, "text-anchor": "middle", fill: "#B5AEC6" }, "On the back"), ["PL", "PR"].map(spot)])));
}
const pick = (name) => { me.picked = name; A.render(); document.querySelector(`.pad [data-id="pad ${name}"]`)?.focus(); };

// ---- tabs ----------------------------------------------------------------
function buttonsTab(prof) {
  const name = me.picked, now = name && prof.buttons[name], options = Object.entries(u.CHOICES);
  const known = name && options.some(([, codes]) => codes.includes(now));
  const choose = name && h("select", { "aria-label": `What ${u.BUTTON_NAMES[name]} does`, "data-id": "job", disabled: !!me.busy, onchange: (e) => change("button", Number(e.target.value), name) },
    !known && h("option", { value: now, disabled: now !== 0x10000 }, u.functionName(now)), options.map(([group, codes]) => h("optgroup", { label: group }, codes.map((c) => h("option", { value: c }, u.functionName(c))))));
  if (choose) choose.value = String(now);
  return [picture(prof), h("section", { class: "card", "aria-live": "polite" }, name ? row(h("div", { class: "stack tight grow" }, h("h2", {}, u.BUTTON_NAMES[name]), p(now === u.NORMAL[name] ? (now ? "Its normal job." : "Does nothing unless you give it a job.") : "Changed. Marked with a purple dot.", "muted")),
    choose, now !== u.NORMAL[name] && button("Back to normal", () => change("button", u.NORMAL[name], name), { disabled: me.busy }))
    : [h("h2", {}, "Pick a button"), p("Click any button, bumper, trigger or stick to choose what it does.")])];
}
function slider(label, what, index, value, max, min = 0) {
  const text = (n) => (what === "speed" ? String(n) : `${Math.round((n / max) * 100)}%`), out = h("output", {}, text(value));
  return h("label", { class: "slider" }, h("span", {}, label), h("input", { type: "range", min, max, value, "data-id": `${what} ${index}`, disabled: !!me.busy,
    oninput: (e) => { out.textContent = text(e.target.value); if (what === "speed") sliding(what, Number(e.target.value), index); }, onchange: (e) => change(what, Number(e.target.value), index) }), out);
}
const sticksTab = (prof) => [h("div", { class: "two settings" },
  ["Left stick", "Right stick"].map((t, i) => card(h("h2", {}, t), slider("Starts moving at", "sticks", i * 2, prof.sticks[i * 2], 128), slider("Full push at", "sticks", i * 2 + 1, prof.sticks[i * 2 + 1], 128))),
  ["Left trigger", "Right trigger"].map((t, i) => card(h("h2", {}, t), slider("Starts working at", "triggers", i * 2, prof.triggers[i * 2], 255), slider("Fully pressed at", "triggers", i * 2 + 1, prof.triggers[i * 2 + 1], 255))),
  card(h("h2", {}, "Vibration"), ["Left", "Right"].map((t, i) => slider(t, "rumble", i, prof.rumble[i], 100))),
  card(h("h2", {}, "Swap and flip"), Object.entries(u.SWITCHES).map(([bit, text]) => h("label", { class: "check" }, h("input", { type: "checkbox", "data-id": `switch ${bit}`, checked: !!(prof.switches & bit), disabled: !!me.busy,
    onchange: (e) => change("switch", e.target.checked, Number(bit)) }), text)))), p("If a stick drifts by itself, raise its \"Starts moving at\" a little.", "muted")];
const colour = (label, what, index, value) => h("label", { class: "check" }, h("input", { type: "color", value, "data-id": `${what} colour ${index}`, disabled: !!me.busy, oninput: (e) => sliding(what, e.target.value, index), onchange: (e) => change(what, e.target.value, index) }), label);
function liveSwitch() {
  const active = u.activeProfile(me.state.block), ok = me.slot === active && u.profile(me.state.block, me.slot).on;
  return [h("label", { class: "check" }, h("input", { type: "checkbox", "data-id": "live lights", checked: live.on, disabled: !!me.busy || !ok, onchange: (e) => (e.target.checked ? startLive() : stopLive()) }), h("strong", {}, "Show on my controller as I choose")),
    p(!ok ? (me.slot === active ? "Save this profile to the controller first, then you can see its lights live." : "This only works for the profile in use. Press the profile button on the controller until this one is on, then Read again.")
      : live.on ? "Live. These colours are only being shown, so press Review and save to keep them." : "Your colours show straight away, but aren't kept until you save.", live.on ? "good small" : "muted small")];
}
const lightsTab = (prof) => [card(h("h2", {}, "Lighting style"), p("This one is shared by all three profiles.", "muted"),
  select("Lighting style", [...(me.theme in u.THEMES ? [] : [[String(me.theme), "Not recognised"]]), ...Object.entries(u.THEMES)], String(me.theme), (v) => { if (v in u.THEMES) me.theme = Number(v); A.render(); kick(); }, { disabled: !!me.busy }), liveSwitch()),
  me.theme === 2 && card(h("h2", {}, "Glow"), colour("Main colour", "glow", 0, prof.glow[0]), colour("Background", "glow", 1, prof.glow[1])),
  me.theme === 3 && card(h("h2", {}, "Spin"), colour("Main colour", "spin", 0, prof.spin[0]), colour("Background", "spin", 1, prof.spin[1]), slider("Speed", "speed", 0, prof.speed, 15, 1)),
  me.theme === 4 && card(h("h2", {}, "My colours"), h("label", { class: "check" }, h("input", { type: "color", value: prof.mine[0], "data-id": "all lights", disabled: !!me.busy,
    oninput: (e) => { for (let i = 0; i < 24; i++) sliding("mine", e.target.value, i); }, onchange: (e) => { for (let i = 0; i < 24; i++) me.draft = u.edit(me.draft, me.slot, "mine", e.target.value, i); A.render(); } }), "Set all 24 lights"),
  h("div", { class: "lights" }, prof.mine.map((c, i) => h("label", {}, h("input", { type: "color", value: c, "data-id": `mine ${i}`, disabled: !!me.busy, oninput: (e) => sliding("mine", e.target.value, i), onchange: (e) => change("mine", e.target.value, i) }), String(i + 1)))))];

// ---- the secret code, on this page only --------------------------------------
const code = secret(), KEYS = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", b: "B", a: "A" };
const listening = () => here() && document.hasFocus() && !tests.on && !document.querySelector("dialog[open]");
async function openArcade() {
  try { if (desktop?.arcade) return await desktop.arcade(); } catch { /* fall through to a button */ }
  // Browsers only allow a new window straight after a click, so offer one if it's refused.
  if (!window.open("arcade.html", "8bitredo-arcade", "popup,width=960,height=780")) say("good", "You found the secret arcade!", "arcade");
}
let before = new Set();
setInterval(() => {
  if (!listening()) { before = new Set(); return; }
  const pad = pickPad(navigator.getGamepads?.() ?? []), down = (pad && readPad(pad)?.down) ?? new Set();
  let found = false;
  for (const name of down) if (!before.has(name)) found = code(name) || found;
  before = down;
  if (found) openArcade();
}, 16);
addEventListener("keydown", (e) => { const name = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (name && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && listening() && !e.target.closest?.("input, select, textarea") && code(name)) openArcade(); });

// ---- test ----------------------------------------------------------------
const tests = { on: false, ending: false, result: "", tested: new Set(), reach: { left: [], right: [] }, before: new Set(), goals: [], borrowed: null, shared: false, extra: [] };
desktop?.onPad?.((state) => {
  tests.borrowed = state && { ...state, down: new Set(state.down) };
  if (state && String(state.extra ?? []) !== String(tests.extra)) { tests.extra = state.extra ?? []; if (tests.on) A.render(); }
  if (state?.shaken === false) padSet("shake", "It won't vibrate over this connection.");
});
/** Asks to be the only program hearing the controller, so Steam doesn't react to the Home button. */
const borrow = async () => {
  const ours = await desktop?.borrowPad?.().catch(() => false);
  if (!tests.on) return desktop?.returnPad?.().catch(() => {});
  tests.shared = !ours;
  document.getElementById("pad-shared")?.toggleAttribute("hidden", !tests.shared);
};
const tapB = tripleTap(), tapEsc = tripleTap();
function startTest() {
  if (tests.goals.every((g) => tests.tested.has(g))) tests.tested.clear();
  Object.assign(tests, { on: true, extra: [], ending: false, result: "", reach: { left: [], right: [] } });
  tapB.reset(); tapEsc.reset();
  A.render();
  borrow();
  startCapture({ onfocus: borrow, onkey: (e) => { if (e.type !== "keydown" || e.repeat) return; if (e.code !== "Escape") tapEsc.reset(); else if (tapEsc.tap()) stopTest(); } });
}
export function stopTest() {
  if (!tests.on) return;
  const left = tests.goals.filter((g) => !tests.tested.has(g));
  Object.assign(tests, { on: false, ending: false, result: left.length ? `${left.length} not tested: ${left.map((g) => u.BUTTON_NAMES[g]).join(", ")}.` : `All ${tests.goals.length} buttons work.` });
  endCapture();
  desktop?.returnPad?.().catch(() => {});
  tests.borrowed = null;
  A.render();
}
const padSet = (id, text) => { const el = document.getElementById(id); if (el && el.textContent !== text) el.textContent = text; };
function dial(side) {
  return h("div", { class: "dial" }, h("strong", {}, `${side === "left" ? "Left" : "Right"} stick`), s("svg", { viewBox: "-56 -56 112 112", role: "img", "aria-label": `${side} stick position` },
    s("circle", { r: 50, fill: "#131019", stroke: "#3B3350", "stroke-width": 1.5 }), s("path", { d: "M-50 0H50M0-50V50", stroke: "#3B3350" }), s("path", { class: `reach ${side}`, fill: "#513775", "fill-opacity": 0.6, stroke: "#B79AE6" }), s("circle", { class: `spot ${side}`, r: 5, fill: "#76B900" })),
    h("span", { id: `at-${side}`, class: "muted small" }, "Not moved yet"));
}
function testTab() {
  const wireless = tests.extra.length > 0, active = !wireless && me.state && u.activeProfile(me.state.block), saved = typeof active === "number" && me.state ? u.profile(me.state.block, active) : null;
  const jobs = saved?.on ? saved.buttons : u.NORMAL, prof = saved ?? u.profile(new Uint8Array(u.BLOCK), 0);
  const from = (sig) => (tests.extra.includes(sig) ? [sig] : sources(sig, jobs, u.NORMAL)), goals = tests.goals = [...SIGNALS, ...tests.extra].map((sig) => from(sig)[0]).filter(Boolean);
  const board = picture(prof, () => {});
  board.classList.add("testing");
  const caps = Object.fromEntries(["L3", "R3"].map((n) => [n, board.querySelector(`[data-id="pad ${n}"] .cap`)]));
  const step = () => {
    if (!board.isConnected || !tests.on) return;
    requestAnimationFrame(step);
    const pad = pickPad(navigator.getGamepads?.() ?? []), now = tests.borrowed ?? (pad && readPad(pad));
    if (!now) return padSet("pad-count", pad ? "This controller reports its buttons in a way I don't know yet" : "Press any button to wake it up");
    for (const sig of now.down) if (!tests.before.has(sig)) { if (sig !== "B") tapB.reset(); else if (tapB.tap()) tests.ending = true; }
    tests.before = now.down;
    const down = new Set([...now.down].flatMap((sig) => { const found = from(sig); if (found[0]) tests.tested.add(found[0]); return found; }));
    for (const el of board.querySelectorAll("[data-id]")) { const n = el.dataset.id.slice(4); el.classList.toggle("down", down.has(n)); el.classList.toggle("tested", tests.tested.has(n)); }
    for (const [side, cap] of [["left", "L3"], ["right", "R3"]]) {
      const [x, y] = now[side], far = Math.hypot(x, y), reach = tests.reach[side], at = Math.round(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 48) % 48;
      if (far > Math.hypot(...(reach[at] ?? [0, 0]))) reach[at] = [x, y];
      caps[cap].setAttribute("transform", `translate(${x * 3} ${y * 3})`);
      document.querySelector(`.spot.${side}`)?.setAttribute("transform", `translate(${x * 50} ${y * 50})`);
      const points = Array.from({ length: 48 }, (_, i) => reach[i]).filter(Boolean);
      document.querySelector(`.reach.${side}`)?.setAttribute("d", points.length > 2 ? `M${points.map(([a, b]) => `${(a * 50).toFixed(1)} ${(b * 50).toFixed(1)}`).join("L")}Z` : "");
      padSet(`at-${side}`, `${Math.round(far * 100)}% from centre`);
    }
    for (const [side, v] of [["LT", now.lt], ["RT", now.rt]]) { const m = document.getElementById(`meter-${side}`); if (m) m.value = v; padSet(`at-${side}`, `${Math.round(v * 100)}%`); }
    const done = goals.filter((g) => tests.tested.has(g)).length;
    padSet("pad-count", `${done} of ${goals.length} buttons tested`);
    if (done === goals.length) tests.ending = true;
    if (tests.ending && !now.down.size) stopTest();              // wait until everything is let go
  };
  if (tests.on) requestAnimationFrame(step);
  const seen = goals.filter((g) => tests.tested.has(g));
  for (const el of board.querySelectorAll("[data-id]")) el.classList.toggle("tested", tests.tested.has(el.dataset.id.slice(4)));
  const shake = (strong, weak) => () => { if (tests.borrowed) return (strong ? desktop.rumbleLeft : desktop.rumbleRight)().catch(() => {}); const pad = pickPad(navigator.getGamepads?.() ?? []); if (!pad) return padSet("shake", "Press any button on the controller first.");
    if (!pad.vibrationActuator) return padSet("shake", "Vibration can't be tested from here.");
    padSet("shake", ""); pad.vibrationActuator.playEffect("dual-rumble", { duration: 700, strongMagnitude: strong, weakMagnitude: weak }).catch(() => padSet("shake", "The controller didn't accept that.")); };
  const without = u.BUTTONS.filter((b) => !tests.extra.includes(b) && !SIGNALS.some((sig) => jobs[b] === u.NORMAL[sig]));
  return [row(h("div", { class: "grow stack tight" }, h("h2", { id: "pad-count", "aria-live": "polite" }, tests.on ? "Press any button to wake it up" : tests.result || `${seen.length} of ${goals.length} buttons tested`),
    p(tests.on ? "Tap B three times quickly to finish. It also finishes by itself once every button is tested." : desktop ? "Holds on to your presses until you finish, so other programs don't react." : "Steam or a game may still react while you test. The desktop app can hold the controller back from them.", "muted"),
    p("The Home button may still open Steam during a test, because Steam listens to the controller directly. It still counts as tested.", "muted small"),
    tests.on && h("p", { id: "pad-shared", class: "warn small", hidden: !tests.shared }, "I couldn't get sole use of the controller, so Steam or a game might still react to it.")),
    !tests.on && button("Clear", () => { Object.assign(tests, { result: "", reach: { left: [], right: [] } }); tests.tested.clear(); A.render(); }), tests.on ? button("Finish", stopTest, { primary: true }) : button("Start button test", startTest, { primary: true })), board,
    card(h("div", { class: "dials" }, dial("left"), dial("right"), h("div", { class: "stack grow" }, ["LT", "RT"].map((n) => h("label", { class: "slider" }, h("span", {}, n === "LT" ? "Left trigger" : "Right trigger"), h("meter", { id: `meter-${n}`, min: 0, max: 1 }), h("output", { id: `at-${n}` }, "0%"))),
      h("strong", {}, "Vibration"), row(button("Left", shake(1, 0), { id: "shake left" }), button("Right", shake(0, 1), { id: "shake right" }), h("span", { id: "shake", class: "warn small", "aria-live": "polite" })))),
    p("Roll each stick around its edge: the purple shape should fill the circle. Let go and it should settle close to 0%.", "muted small"),
    without.length > 0 && p(`Not testable yet: ${without.map((b) => u.BUTTON_NAMES[b]).join(", ")}. ${wireless ? "It works on the controller itself." : "By cable, the controller only reports these once they have a job that shows up here, such as A. Buttons with the same job light up together. Over Bluetooth, the four extra buttons show up by themselves."}`, "muted small"))];
}

function backupsTab() {
  const all = store.backups(u.FORMAT);
  const load = async (b) => {
    try {
      const saved = await u.verifyBackup(b), block = u.restoreOver(me.state.block, saved.block);
      Object.assign(me, { draft: block, theme: saved.theme ?? me.state.theme });
      if (!waiting()) return say("good", "Your controller already matches this backup.");
      A.render();
      review();
    } catch (error) { say("bad", error.message); }
  };
  const open = h("input", { type: "file", accept: ".json,application/json", class: "sr", id: "open-pad-backup", onchange: async () => {
    try {
      const file = open.files[0];
      if (!file) return;
      if (file.size > 5e6) throw new DeviceError("That file is too big to be a backup.");
      let body;
      try { body = JSON.parse(await file.text()); } catch { throw new DeviceError("That file isn't a backup."); }
      say("good", `Added and checked: ${await store.saveBackup(body, u.verifyBackup)}`);
    } catch (error) { say("bad", error.message); }
  } });
  return [p("One is saved automatically before every change. They cover all three profiles and the lighting style, but not macro recordings, firmware or wireless pairing.", "muted"),
    card(row(h("h2", { class: "grow" }, "Controller backups"), open, h("label", { for: "open-pad-backup", class: "button" }, "Open a backup file"), button("Back up now", async () => {
      try { say("good", `Saved and checked: ${await backUp(me.state)}`); } catch (error) { say("bad", error.message); }
    }, { primary: true, disabled: !me.state || me.busy })),
    all.length ? h("div", { class: "backups" }, all.map((b) => { const when = new Date(b.created).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium" }), id = b.sha256.slice(0, 8);
      return h("div", { class: "backup" }, h("strong", { class: "grow" }, when), button("Download", () => download(`controller_${b.created.slice(0, 19).replace("T", "_").replaceAll(":", "")}.json`, JSON.stringify(b, null, 2) + "\n"), { id: `download ${id}` }),
        button("Restore", () => load(b), { id: `restore ${id}`, disabled: !me.state || !!me.busy || !u.editable(me.state.block) }),
        button("Delete", () => { const el = dialog([h("h2", {}, "Delete this backup?"), p(`${when}. This can't be undone.`), row(h("span", { class: "spacer" }), button("Keep it", () => el.close()), button("Delete", () => el.close("yes")))],
          { label: "Delete this backup?", onclose: (r) => { if (r === "yes") { store.removeBackup(b.sha256); A.render(); } } }); }, { id: `delete ${id}` })); })) : p("None yet.", "muted"))];
}

export function controllerPage(about, { allowButton, linuxSetup }) {
  const tabs = !me.device ? { test: ["Test", null], about: ["About", () => about] } : { buttons: ["Buttons", buttonsTab], sticks: ["Sticks and triggers", sticksTab], lights: ["Lights", lightsTab], test: ["Test", null], backups: ["Backups", backupsTab], about: ["About", () => about] };
  const tab = tabs[A.route()[2]] ? A.route()[2] : me.device ? "buttons" : "about", { state } = me, prof = state && u.profile(me.draft, me.slot), active = state && u.activeProfile(state.block);
  const locked = state && !u.editable(state.block);
  const n = me.notice, message = n && h("section", { class: `card ${n.kind === "good" ? "happy" : "notice"}` }, p(n.text), n.action === "arcade" ? row(button("Open the arcade", () => window.open("arcade.html", "8bitredo-arcade", "popup,width=960,height=780"), { primary: true })) : n.action && row(desktop ? allowButton() : button("Linux setup", linuxSetup, { primary: true })));
  const bar = h("div", { class: "tabs", role: "tablist", "aria-label": "Ultimate 2 Wireless" }, Object.entries(tabs).map(([id, [name]]) =>
    h("button", { type: "button", role: "tab", "data-id": `tab ${id}`, "aria-selected": String(id === tab), onclick: () => A.go(`device/${HERE}/${id}`) }, name)));
  if (tab === "about") return [bar, message, about];
  if (!me.device) return [bar, message, h("div", { class: "row top" }, h("div", { class: "stack tight grow" }, h("h1", {}, "Ultimate 2 Wireless"), p("Not connected by cable. You can still test it over Bluetooth or its receiver, but changing settings needs the cable.", "muted")),
    select("Controller colour", Object.entries(BODIES).map(([k, [name]]) => [k, name]), padColour(), (v) => { store.set("pad_colour", v); A.render(); })), testTab()];
  const again = button(state ? "Read again" : "Read my controller", () => {
    if (!waiting()) return read();
    const el = dialog([h("h2", {}, "Read it again?"), p("You'll lose the changes you haven't saved."), row(h("span", { class: "spacer" }), button("Keep my changes", () => el.close()), button("Read again", () => el.close("yes")))], { label: "Read it again?", onclose: (r) => { if (r === "yes") read(); } });
  }, { id: "read pad", primary: !state, disabled: me.busy });
  const head = h("div", { class: "row top" }, h("div", { class: "stack tight grow" }, h("span", { class: `pill ${state ? "live" : ""}` }, me.busy ? "WORKING…" : state ? `LIVE, ${me.device.productId === 0x6013 ? "RECEIVER" : "USB CABLE"}` : "FOUND, NOT READ YET"), h("h1", {}, "Ultimate 2 Wireless"),
    p(me.busy || (state ? `Firmware ${state.firmware.toFixed(2)}` : "Press Read my controller to see its settings."), "muted")),
  (tab === "buttons" && state || tab === "test") && select("Controller colour", Object.entries(BODIES).map(([k, [name]]) => [k, name]), padColour(), (v) => { store.set("pad_colour", v); A.render(); }), again);
  if (tab === "backups") return [bar, message, head, backupsTab(), waiting() && saveBar()];
  if (tab === "test") return [bar, message, head, testTab()];
  if (!state) return [bar, message, head];
  const profiles = row(select("Profile", [0, 1, 2].map((i) => { const x = u.profile(me.draft, i); return [String(i), `Profile ${i + 1}${x.on ? `: ${x.name || "no name"}` : ", not set up"}${i === active ? " (in use)" : ""}`]; }), String(me.slot), (v) => { me.slot = Number(v); stopLive(); A.render(); }),
    prof.on && !locked && button("Rename", () => nameIt("Rename this profile", prof.name, "Rename", (name) => { me.draft = u.edit(me.draft, me.slot, "name", name); }), { disabled: me.busy }),
    prof.on && !locked && button("Copy to…", copyTo, { id: "copy pad profile", disabled: me.busy }),
    prof.on && me.slot !== active && h("span", { class: "muted small" }, "Switch to it with the profile button on the controller."));
  if (locked) return [bar, message, head, card(p("The controller is in a different mode. Switch it to Xbox (X) mode, then press Read again to change its settings.", "warn"))];
  if (!prof.on) return [bar, message, head, profiles, card(h("h2", {}, `Profile ${me.slot + 1} isn't set up yet`), p("Set it up to start changing things. It begins with every button doing its normal job.", "muted"),
    row(button("Set up this profile", () => nameIt("Name this profile", `Profile ${me.slot + 1}`, "Set it up", (name) => { me.draft = u.setUp(me.draft, me.slot, name); }), { primary: true, disabled: me.busy }))), waiting() && saveBar()];
  return [bar, message, head, profiles, tabs[tab][1](prof), waiting() && saveBar()];
}
const saveBar = () => h("div", { class: "savebar row", role: "region", "aria-label": "Unsaved changes" }, h("strong", { class: "grow" }, "You have changes that aren't on the controller yet."),
  button("Undo them", () => { Object.assign(me, { draft: me.state.block, theme: me.state.theme }); A.render(); kick(); }, { disabled: me.busy }), button("Review and save", review, { primary: true, disabled: me.busy }));
