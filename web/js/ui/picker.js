// Choosing what a key or button does: one action, a shortcut like Ctrl + C, or a macro.
import { usageOf } from "../core/keytest.js";
import * as mac from "../core/macros.js";
import { CHOICES, NOTHING, chord, decodeAction, defaultAction, encodeAction, hex } from "../core/protocol.js";
import * as store from "../core/store.js";
import { KEYBOARD_ACTIONS } from "../data/keys.js";
import * as A from "./app.js";
import { endCapture, startCapture } from "./capture.js";
import { button, dialog, h, select } from "./dom.js";
import { app, desktop } from "./state.js";

const p = (text, cls) => h("p", { class: cls }, text);
const row = (...children) => h("div", { class: "row" }, children);
const [CTRL, SHIFT, ALT, SUPER] = Object.keys(mac.MODS).map(Number);
const K = Object.fromEntries(Object.entries(KEYBOARD_ACTIONS).map(([code, name]) => [name, Number(code)]));
const COMMON = [["Copy", [CTRL], K.C], ["Paste", [CTRL], K.V], ["Cut", [CTRL], K.X], ["Undo", [CTRL], K.Z], ["Select all", [CTRL], K.A], ["Save", [CTRL], K.S], ["Find", [CTRL], K.F],
  ["New tab", [CTRL], K.T], ["Close tab", [CTRL], K.W], ["Reopen tab", [CTRL, SHIFT], K.T], ["Paste plain text", [CTRL, SHIFT], K.V], ["Switch window", [ALT], K.Tab], ["Close window", [ALT], K.F4], ["Lock screen", [SUPER], K.L], ["Show desktop", [SUPER], K.D]];

const keyOf = (steps) => JSON.stringify(steps);
const recipes = () => { const all = store.get("recipes", {}); return all && typeof all === "object" ? all : {}; };
const remember = (steps, items) => store.set("recipes", Object.fromEntries([[keyOf(steps), items], ...Object.entries(recipes())].slice(0, 40)));
const compact = (mods, key) => mac.comboName(mods, key).replaceAll(" ", "").slice(0, mac.NAME_MAX);

/** Ctrl, Shift, Alt and Super ticks, a key, ready-made picks, and a button that listens for the real thing. */
function comboChooser(onchange, extra = null) {
  let key = null;
  const ticks = Object.entries(mac.MODS).map(([code, name]) => [Number(code), h("input", { type: "checkbox", "aria-label": name, onchange: () => tell() }), name]);
  const keys = select("Key", [["", "Choose a key"], ...Object.entries(KEYBOARD_ACTIONS)], "", (v) => { key = v ? Number(v) : null; tell(); });
  const picks = select("Common shortcuts", [["", "Common shortcuts"], ...COMMON.map(([name, mods, k], i) => [String(i), `${name}: ${mac.comboName(mods, k)}`])], "", (v) => { if (v) put(COMMON[v][1], COMMON[v][2]); });
  const listen = button("Press it instead", () => {
    listen.textContent = "Listening… press your shortcut";
    let heard = false;
    startCapture({ onblur: stop, onkey: (e) => {
      if (e.type === "keyup") { if (heard) stop(); return; }
      const code = usageOf(e.code);
      if (e.repeat || code === null || !(code in KEYBOARD_ACTIONS)) return;
      heard = true;
      put([[e.ctrlKey, CTRL], [e.shiftKey, SHIFT], [e.altKey, ALT], [e.metaKey, SUPER]].filter(([on]) => on).map(([, c]) => c), code);
    } }, "LISTENING");
  }, { id: "listen" });
  const stop = () => { endCapture(); listen.textContent = "Press it instead"; };
  const put = (mods, k) => { ticks.forEach(([code, box]) => { box.checked = mods.includes(code); }); key = k; keys.value = String(k); tell(); };
  const value = () => (key === null ? null : { mods: ticks.filter(([, box]) => box.checked).map(([code]) => code), key });
  const tell = () => onchange(value());
  return { el: h("div", { class: "stack" }, row(ticks.map(([, box, name]) => h("label", { class: "check" }, box, name)), keys), row(picks, listen, extra)), value, put, stop,
    clear: () => { ticks.forEach(([, box]) => { box.checked = false; }); key = null; keys.value = picks.value = ""; } };
}

export function picker(position, name) {
  const normal = defaultAction(position), live = A.live(), shown = app.state, macro = shown.macros?.find((m) => m.position === position) ?? null;
  const now = A.labelOf(position), current = now ?? (normal ? "Its normal job" : "No job yet"), canMacro = !normal && !!shown.macros;
  const nowRaw = shown.mappings.find((m) => m.position === position)?.action?.raw ?? null;
  const apply = button("Apply to keyboard", () => el.close("apply"), { primary: true });
  const preview = h("div", { class: "stack tight", "aria-live": "polite" }), body = h("div", { class: "stack" });
  let mode = "", chosen = null, closing = () => {};       // chosen: { action } or { macro }, plus label

  const choose = (next, problem = "") => {
    chosen = next;
    const same = next && (next.macro ? macro && mac.sameMacro(next.macro, macro) : !macro && (next.action === null ? !now : hex(next.action) === nowRaw && (!next.open || next.label === now)));
    preview.replaceChildren(h("strong", {}, `Now: ${current}`), h("strong", {}, `New: ${next?.label ?? "not chosen yet"}`), ...(problem ? [p(problem, "warn small")] : same ? [p("That's what it does already.", "muted small")] : []));
    apply.disabled = !next || same || !live;
  };

  // ---- one action
  function actions() {
    let group = "Music and sound";
    const list = h("div", { class: "options", role: "radiogroup", "aria-label": "Actions" });
    const groups = select("Type of action", Object.keys(CHOICES).map((g) => [g, g]), group, (v) => { group = v; fill(); });
    const search = h("input", { type: "search", placeholder: "Search all actions", "aria-label": "Search all actions", oninput: () => fill() });
    const fill = () => {
      const wanted = search.value.trim().toLowerCase();
      groups.disabled = !!wanted;
      choose(null);
      const found = (wanted ? Object.values(CHOICES).flat() : CHOICES[group]).filter((a) => decodeAction(a).name.toLowerCase().includes(wanted));
      list.replaceChildren(...found.map((a) => h("label", {}, h("input", { type: "radio", name: "action", onchange: () => choose({ action: a, label: decodeAction(a).name }) }), decodeAction(a).name)));
      if (!found.length) list.append(p("Nothing matches.", "muted"));
    };
    fill();
    return [row(search, groups), list];
  }

  // ---- shortcut
  const asShortcut = ({ mods, key }) => {
    if (mods.length < 2) return choose({ action: mods.length ? chord(mods[0], key) : encodeAction(0x07, key), label: mods.length ? mac.comboName(mods, key) : KEYBOARD_ACTIONS[key] });
    if (!canMacro) return choose(null, normal ? "An ordinary key can hold one of Ctrl, Shift, Alt or Super. For two or more, use the small B and A keys or a plug-in button." : "I couldn't read this keyboard's macros, so only one of Ctrl, Shift, Alt or Super will fit.");
    const items = [{ combo: { mods, key } }];
    choose({ macro: { position, name: compact(mods, key), repeats: 1, steps: mac.compile(items) }, items, label: mac.comboName(mods, key) });
  };
  function shortcut() {
    const c = comboChooser((v) => (v ? asShortcut(v) : choose(null)));
    closing = c.stop;
    choose(null);
    return [p("Tick what's held down, then choose the key. Or press the real thing.", "muted"), c.el];
  }

  // ---- macro
  function builder() {
    choose(null);
    if (!canMacro) return [p(normal ? "Macros go on the small B and A keys and your plug-in buttons, so ordinary keys stay safe." : "I couldn't read this keyboard's macros, so I won't risk adding one.", "warn")];
    const items = structuredClone((macro && recipes()[keyOf(macro.steps)]) ?? []), list = h("ol", { class: "steps" }), count = p("", "muted small");
    const label = h("input", { type: "text", maxlength: mac.NAME_MAX, value: macro?.name ?? "", placeholder: "Name", "aria-label": "Macro name", oninput: () => draw() });
    const times = h("input", { type: "number", min: 1, max: mac.MAX_REPEATS, value: String(Math.min(macro?.repeats ?? 1, mac.MAX_REPEATS)), "aria-label": "Times to play", oninput: () => draw() });
    const draw = () => {
      list.replaceChildren(...items.map((item, i) => h("li", {}, h("div", { class: "row" }, h("span", { class: "grow" }, mac.itemName(item)),
        button("Up", () => { items.splice(i - 1, 0, ...items.splice(i, 1)); draw(); }, { id: `up ${i}`, disabled: !i, "aria-label": `Move step ${i + 1} up` }), button("Remove", () => { items.splice(i, 1); draw(); }, { id: `remove ${i}`, "aria-label": `Remove step ${i + 1}` })))));
      if (!items.length) { list.append(h("li", { class: "muted" }, macro ? `Now: ${mac.describeSteps(macro.steps)}. Add steps to replace it.` : "Nothing yet. Add a step below.")); count.textContent = ""; return choose(null); }
      try {
        const steps = mac.compile(items), repeats = Number(times.value);
        count.textContent = `Uses ${steps.length} of ${mac.MAX_STEPS} steps.`;
        if (!Number.isInteger(repeats) || repeats < 1 || repeats > mac.MAX_REPEATS) return choose(null, `Play it between 1 and ${mac.MAX_REPEATS} times.`);
        const made = { position, name: label.value.trim() || "Macro", repeats, steps };
        mac.check(made);
        choose({ macro: made, items: structuredClone(items), label: `Macro "${made.name}"${repeats > 1 ? `, ${repeats} times` : ""}` });
      } catch (error) { count.textContent = ""; choose(null, error.message); }
    };
    const add = (item) => { items.push(item); draw(); };
    const addCombo = button("Add shortcut", () => { add({ combo: c.value() }); c.clear(); addCombo.disabled = true; }, { disabled: true }), c = comboChooser((v) => { addCombo.disabled = !v; }, addCombo);
    closing = c.stop;
    const text = h("input", { type: "text", placeholder: "Text to type", "aria-label": "Text to type", maxlength: 66, onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); type(); } } });
    const type = () => { const problem = !text.value ? "Type some text first." : mac.textProblem(text.value); if (problem) return choose(chosen, problem); add({ text: text.value }); text.value = ""; };
    const wait = h("input", { type: "number", min: 1, max: 60000, value: "100", "aria-label": "Milliseconds to wait" });
    draw();
    return [h("div", { class: "row naming" }, label, h("label", { class: "check" }, "Play", times, "times")), list, count,
      h("div", { class: "adders" }, h("div", { class: "stack" }, h("h3", {}, "Shortcut or key"), c.el),
        h("div", { class: "stack" }, h("h3", {}, "Text"), row(text, button("Add text", type)), p("Don't use this for passwords. Anyone can read them back from the keyboard.", "muted small")),
        h("div", { class: "stack" }, h("h3", {}, "Wait"), row(wait, "milliseconds", button("Add wait", () => { const ms = Number(wait.value); if (Number.isInteger(ms) && ms > 0 && ms <= 60000) add({ wait: ms }); else choose(chosen, "A wait has to be between 1 and 60,000 milliseconds."); }))))];
  }

  // ---- open something
  function opener() {
    choose(null);
    if (!desktop?.launchSet) return [p("Buttons can open apps, folders and websites when you use the desktop app. A web page isn't allowed to.", "muted")];
    if (!app.launch.works) return [p("This works on the KDE Plasma desktop for now. Yours looks like a different one.", "muted")];
    const area = h("div", { class: "stack" }), want = (target, title) => {
      if (!A.spareFor(target)) return choose(null, "All five are in use. Clear a button that opens something first.");
      choose({ action: A.spareAction(A.spareFor(target)), open: target, label: `Open ${title}` });
    };
    const kinds = {
      app: ["App", () => {
        const list = h("div", { class: "options", role: "radiogroup", "aria-label": "Apps" }, p("Looking for your apps…", "muted")), search = h("input", { type: "search", placeholder: "Search your apps", "aria-label": "Search your apps", oninput: () => fill() });
        let apps = [];
        const fill = () => {
          const wanted = search.value.trim().toLowerCase(), found = apps.filter((a) => a.name.toLowerCase().includes(wanted));
          choose(null);
          list.replaceChildren(...(found.length ? found.map((a) => h("label", {}, h("input", { type: "radio", name: "app", onchange: () => want({ kind: "app", value: a.id }, a.name) }), a.name)) : [p("Nothing matches.", "muted")]));
        };
        desktop.launchApps().then((all) => { apps = all; if (list.isConnected) fill(); }, (error) => list.replaceChildren(p(error.message, "bad")));
        return [row(search), list];
      }],
      folder: ["Folder", () => {
        const shown = p("No folder chosen yet.", "muted");
        return [row(button("Choose a folder", async () => { try { const f = await desktop.launchFolder(); if (f && shown.isConnected) { shown.textContent = f.value; want({ kind: "folder", value: f.value }, f.name); } } catch (error) { choose(null, error.message); } }, { primary: true })), shown];
      }],
      website: ["Website", () => [h("input", { type: "text", placeholder: "https://", "aria-label": "Web address", oninput: (e) => {
        const typed = e.target.value.trim();
        if (!typed) return choose(null);
        try {
          const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^[^/]*:\d/.test(typed) ? typed : `https://${typed}`);
          if (!/^https?:$/.test(url.protocol) || !/\.|^localhost$/.test(url.hostname) || url.username) throw new Error();
          want({ kind: "website", value: url.href }, url.host.replace(/^www\./, ""));
        } catch { choose(null, "Type a full web address, such as https://example.com"); }
      } })]],
    };
    const pickers = Object.entries(kinds).map(([id, [title]]) => button(title, () => turn(id), { id: `open ${id}` }));
    const turn = (id) => { pickers.forEach((b) => { const on = b.dataset.id === `open ${id}`; b.setAttribute("aria-pressed", String(on)); }); choose(null); area.replaceChildren(...kinds[id][1]()); };
    turn("app");
    return [h("div", { class: "row pickers" }, pickers), area, p("KDE does the opening, so 8BitRedo doesn't need to be running. You can have up to five.", "muted small")];
  }

  const modes = { action: ["One action", actions], shortcut: ["Shortcut", shortcut], macro: ["Macro", builder], open: ["Open something", opener] };
  const tabs = Object.entries(modes).map(([id, [title]]) => h("button", { type: "button", role: "tab", "data-id": `mode ${id}`, onclick: () => open(id) }, title));
  const open = (id) => {
    if (id === mode) return;
    closing(); closing = () => {};
    mode = id;
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.id === `mode ${id}`)));
    body.replaceChildren(...modes[id][1]());
  };
  const clear = now && button(normal ? "Back to normal" : "Clear this button", () => { body.querySelectorAll("input[type=radio]").forEach((i) => { i.checked = false; }); choose({ action: normal ? null : NOTHING, label: normal ? "Its normal job" : "Nothing" }); });
  const note = !live ? "You're looking at the sample, so this can't be applied."
    : `${store.get("has_written", false) ? "" : "This will be the first change made to your keyboard from here. "}I'll save a backup, change only this button, then read everything back to check.`;
  const el = dialog([h("div", { class: "stack tight" }, h("h2", {}, "What should this do?"), p(name, "muted")), h("div", { class: "tabs", role: "tablist", "aria-label": "Kind of action" }, tabs), body, preview, p(note, "muted small"),
    h("div", { class: "row actions" }, clear, h("span", { class: "spacer" }), button("Cancel", () => el.close()), apply)], { label: `Change ${name}`, onclose: (result) => {
    closing();
    if (result !== "apply" || !chosen) return;
    if (app.state !== shown || !A.canChange()) return A.say("warn", "The keyboard was read again while you were choosing. Nothing was changed.");
    if (chosen.open) return A.putOpener(position, chosen.open, name);
    if (!chosen.macro) return A.applyOne(position, chosen.action, name);
    remember(chosen.macro.steps, chosen.items);
    A.putMacro(chosen.macro, `${name}: ${chosen.label}`);
  } });
  el.addEventListener("cancel", (e) => { if (document.body.classList.contains("test-mode")) e.preventDefault(); });
  open(!macro ? "action" : "macro");
}
