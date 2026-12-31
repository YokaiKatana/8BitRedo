// The keyboard's Test tab. It only listens while the test is on and this window is in front, and keeps nothing.
import * as ex from "../core/extras.js";
import { lit } from "../core/keytest.js";
import { NOTHING, hex } from "../core/protocol.js";
import { LAYOUT, POSITIONS } from "../data/keys.js";
import { LOOKS } from "../data/looks.js";
import * as A from "./app.js";
import { keyboard } from "./art.js";
import { endCapture, startCapture, tripleTap } from "./capture.js";
import { button, h } from "./dom.js";
import { app, desktop } from "./state.js";

const KEYS = new Set(LAYOUT.map((k) => k[3]));
const test = { on: false, tested: new Set(), held: new Map(), most: 0, last: "", ending: "", result: "" };
const escape = tripleTap();
const pads = () => ex.everyControl(app.extras).map(([j, c]) => [`pad_${j}_${c}`, app.extras[j].codes[c]]).filter(([, code]) => code);
const goals = () => [...KEYS].map(String).concat(pads().map(([id]) => id));
const idsAt = (position) => (KEYS.has(position) ? [String(position)] : pads().filter(([, code]) => code === position).map(([id]) => id));
const nameOf = (id) => A.pad(id)?.name ?? POSITIONS[id] ?? id;

function update() {
  const down = new Set([...test.held.values()].flat());
  for (const el of document.querySelectorAll(".testing [data-id]")) {
    el.classList.toggle("down", down.has(el.dataset.id));
    el.classList.toggle("tested", test.tested.has(el.dataset.id));
  }
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  const all = goals(), done = all.filter((id) => test.tested.has(id)).length;
  set("key-count", `${done} of ${all.length} tested`);
  set("key-last", test.last || (test.on ? "Press any key." : test.result));
  set("key-held", test.on ? `Held now: ${test.held.size}. Most at once: ${test.most}.` : "");
}
const showing = () => A.route()[0] === "keyboard" && A.route()[1] === "test";
const complete = () => goals().every((id) => test.tested.has(id));
export function stopKeyTest(why = "") {
  if (!test.on) return;
  const left = goals().filter((id) => !test.tested.has(id));
  Object.assign(test, { on: false, ending: "", last: "" });
  test.result = !left.length ? `All ${goals().length} tested. Everything works.` : `${why === "blur" ? "Stopped. " : ""}${left.length} not tested${left.length <= 12 ? `: ${left.map(nameOf).join(", ")}` : ""}.`;
  test.held.clear();
  endCapture();
  A.render();
}
function start() {
  if (complete()) test.tested.clear();
  Object.assign(test, { on: true, ending: "", result: "", last: "", most: 0 });
  escape.reset();
  A.render();
  startCapture({ onkey: press, onblur: () => { test.held.clear(); update(); } });
}
/** Ends once every key is let go, so the last key can't do anything outside the test. */
const settle = () => { if (test.ending && !test.held.size) stopKeyTest(); };
const press = (e) => {
  if (!test.on || !showing()) return;
  if (e.type === "keyup") { test.held.delete(e.code || e.key); update(); return settle(); }
  if (e.repeat) return;
  if (e.code === "Escape") { if (escape.tap()) test.ending = "escape"; } else escape.reset();
  const custom = new Map((app.state?.mappings ?? []).filter((m) => m.action && !(ex.CODES.includes(m.position) && m.action.raw === hex(NOTHING))).map((m) => [m.position, m.action.raw]));
  const ids = lit(e.code || e.key, KEYS, custom).flatMap(idsAt);
  ids.forEach((id) => test.tested.add(id));
  test.held.set(e.code || e.key, ids);
  test.most = Math.max(test.most, test.held.size);
  test.last = ids.length ? ids.map(nameOf).join(" or ") : `Heard ${e.key.length === 1 ? e.key : e.code || e.key}, but it isn't on the picture.`;
  if (complete()) test.ending = "all";
  update();
};
addEventListener("hashchange", () => { if (!showing()) stopKeyTest(); });

export function keyTestTab() {
  const mapped = Object.fromEntries(pads().map(([id, code]) => [id, A.labelOf(code)]).filter(([, job]) => job));
  for (const id of KEYS) { const job = A.labelOf(id); if (job) mapped[id] = job; }
  const names = new Proxy({}, { get: (_, id) => A.pad(id)?.name ?? POSITIONS[id] ?? (/^(slot|jack)_/.test(id) ? `Jack ${id.slice(-1)}` : `${id} control`) });
  const board = h("div", { class: "board testing" }, keyboard({ look: LOOKS[app.edition] ?? LOOKS[""], extras: app.extras, mapped, names, selected: null, profile: app.state?.profile, powered: A.live() }, (id) => {
    if (!goals().includes(id)) return;
    if (!test.tested.delete(id)) test.tested.add(id);
    update();
    if (test.on && complete()) { test.ending = "all"; settle(); }
  }));
  requestAnimationFrame(update);
  return [h("div", { class: "row top" }, h("div", { class: "stack tight grow" }, h("h1", { id: "key-count" }), h("p", { class: "muted" }, test.on ? "Tap Esc three times quickly to finish. It also finishes by itself once everything is tested." : `${desktop ? "Holds on to every key until you finish, so nothing else reacts." : "Your computer may still react to its own shortcuts, such as Print Screen. The desktop app can hold those back."} If a key works but doesn't light up, click it on the picture to tick it off.`)),
    button("Clear", () => { Object.assign(test, { most: 0, last: "", result: "" }); test.tested.clear(); A.render(); }),
    test.on ? button("Finish", () => stopKeyTest(), { primary: true }) : button("Start key test", start, { primary: true })), board,
  h("section", { class: "card" }, h("div", { class: "row" }, h("div", { class: "grow stack tight" }, h("strong", { id: "key-last", "aria-live": "polite" }), h("span", { id: "key-held", class: "muted" })),
    h("p", { class: "muted small" }, test.on ? "" : "It only listens during the test. Nothing is saved.")))];
}
