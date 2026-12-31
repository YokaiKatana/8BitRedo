// The secret arcade: menu, controls, pausing and scores. Each game only knows about its own 320 by 240 screen.
import { pickPad, readPad } from "../core/padtest.js";
import * as store from "../core/store.js";
import { h } from "../ui/dom.js";
import * as blocks from "./blocks.js";
import * as bricks from "./bricks.js";
import { C, H, W, dice, input, speaker, wide, write } from "./engine.js";
import * as runner from "./runner.js";
import * as shooter from "./shooter.js";
import * as snake from "./snake.js";

const GAMES = [runner, blocks, shooter, snake, bricks], root = document.getElementById("arcade");
const calm = matchMedia("(prefers-reduced-motion: reduce)"), sound = speaker(store.get("arcade_quiet", false));
const best = () => store.get("arcade_best", {});
const say = h("div", { class: "sr", role: "status" });

/** A canvas showing one line of pixel lettering. */
function lettering(text, colours, size = 1, cls = "") {
  const el = h("canvas", { width: wide(text, size), height: 5 * size, class: cls, role: "img", "aria-label": text }), g = el.getContext("2d");
  let x = 0;
  text.split("|").forEach((part, i) => { write(g, part, x, 0, colours[i], size); x += part.length * 4 * size; });
  if (text.includes("|")) { const plain = text.replaceAll("|", ""); el.width = wide(plain, size); el.setAttribute("aria-label", plain); x = 0; text.split("|").forEach((part, i) => { write(g, part, x, 0, colours[i], size); x += part.length * 4 * size; }); }
  return el;
}

// ---- controls ------------------------------------------------------------
const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "a", Enter: "a", KeyZ: "a", KeyX: "b", KeyB: "b", Backspace: "b", Escape: "start", KeyP: "start", KeyM: "mute" };
const PADS = { Up: "up", Down: "down", Left: "left", Right: "right", A: "a", X: "a", B: "b", Y: "b", Start: "start", Select: "mute" };
const keys = new Set(), taps = new Set();
let was = new Set(), stickX = 0;
addEventListener("keydown", (e) => {
  const name = KEYS[e.code];
  if (!name || e.ctrlKey || e.metaKey || e.altKey) return;
  if (name === "a" && !playing && e.target.closest?.("button")) return;          // let the browser press the button
  e.preventDefault();
  if (!e.repeat) { keys.add(name); taps.add(name); }
});
addEventListener("keyup", (e) => keys.delete(KEYS[e.code]));
addEventListener("blur", () => { keys.clear(); if (playing) pause(); });
function controls() {
  const pad = document.hasFocus() ? pickPad(navigator.getGamepads?.() ?? []) : null, now = pad && readPad(pad), held = new Set();
  stickX = 0;
  if (now) {
    for (const name of now.down) if (PADS[name]) held.add(PADS[name]);
    const [x, y] = now.left; stickX = x;
    if (x < -0.5) held.add("left"); if (x > 0.5) held.add("right"); if (y < -0.5) held.add("up"); if (y > 0.5) held.add("down");
  }
  const hits = new Set([...taps, ...[...held].filter((n) => !was.has(n))]);
  was = held; taps.clear();
  return { held: new Set([...held, ...keys]), hits, x: stickX };
}

// ---- menu ----------------------------------------------------------------
let playing = null, game = null, cover = null, screen = null, demos = [], state = "menu", scoreboard = null;
function menu(focus = 0) {
  document.title = "8BitRedo Arcade";
  playing = null; state = "menu";
  demos = GAMES.map((m) => ({ m, g: m.create(dice(11)), el: h("canvas", { width: W, height: H, "aria-hidden": "true" }) }));
  demos.forEach((d) => { for (let i = 0; i < 260 && !d.g.over; i++) step(d.g, input(d.g.bot().held, d.g.bot().hits), true); d.g.draw(d.el.getContext("2d")); });
  root.replaceChildren(lettering("8Bit|Redo| Arcade", [C.white, C.green, C.gold], 4, "sign"), h("div", { class: "cabinets" }, demos.map((d) => {
    const top = best()[d.m.info.id] ?? 0;
    return h("button", { type: "button", class: "cabinet", onclick: () => start(d.m) }, d.el, h("strong", {}, d.m.info.title), h("span", {}, d.m.info.blurb), h("span", {}, `Best: ${top}`));
  })), h("p", { class: "hint" }, "D-pad or arrows to choose, A or Enter to play. Select or M turns the sound off."), say);
  root.querySelectorAll(".cabinet")[focus].focus();
}
function browse(hits) {
  const all = [...root.querySelectorAll(".cabinet")], at = Math.max(0, all.indexOf(document.activeElement));
  if (hits.has("a")) return start(GAMES[at]);
  let next = at;
  if (hits.has("right")) next = (at + 1) % all.length;
  if (hits.has("left")) next = (at + all.length - 1) % all.length;
  if (hits.has("down") || hits.has("up")) {
    const mid = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y]; }, [x, y] = mid(all[at]), way = hits.has("down") ? 1 : -1;
    const row = all.map((el, i) => [i, ...mid(el)]).filter(([, , b]) => (b - y) * way > 20).sort((p, q) => Math.abs(p[2] - y) - Math.abs(q[2] - y) || Math.abs(p[1] - x) - Math.abs(q[1] - x));
    if (row.length) next = row[0][0];
  }
  if (next !== at) { all[next].focus(); all[next].scrollIntoView({ block: "nearest" }); sound.play("move"); }
}

// ---- playing -------------------------------------------------------------
const step = (g, controls_, quiet = false) => g.update(controls_, quiet ? () => {} : (name) => sound.play(name));
function start(m) {
  Object.assign(sound, { quiet: store.get("arcade_quiet", false) });
  playing = m; game = m.create(dice(Date.now())); state = "play"; document.title = `${m.info.title}: 8BitRedo Arcade`;
  screen = h("canvas", { width: W, height: H, role: "img", "aria-label": m.info.title }); cover = h("div", { class: "cover", hidden: true }); scoreboard = best()[m.info.id] ?? 0;
  root.replaceChildren(h("div", { class: "stage" }, screen, cover), h("p", { class: "hint" }, `${m.info.help} Plus or Esc pauses.`), say);
  document.activeElement?.blur?.();
  say.textContent = "";
  sound.play("pick");
}
function covered(title, tone, lines, buttons) {
  cover.replaceChildren(lettering(title, [tone], 6), ...lines.map((t) => h("p", {}, t)), h("div", {}, buttons.map(([text, go]) => h("button", { type: "button", onclick: go }, text))));
  cover.hidden = false;
  cover.querySelector("button").focus();
}
function pause() {
  if (state !== "play") return;
  state = "paused";
  covered("Paused", C.gold, [], [["Carry on", resume], ["Quit", quit]]);
}
function resume() { state = "play"; cover.hidden = true; document.activeElement?.blur?.(); }
const quit = () => menu(GAMES.indexOf(playing));
function finish() {
  state = "over";
  const { id } = playing.info, record = game.score > scoreboard;
  if (record) store.set("arcade_best", { ...best(), [id]: game.score });
  say.textContent = `Game over. You scored ${game.score}.`;
  const at = playing;
  setTimeout(() => { if (state === "over" && playing === at) covered("Game over", C.rose, [`Score: ${game.score}`, record ? "New best!" : `Best: ${scoreboard}`], [["Play again", () => start(at)], ["Menu", quit]]); }, 700);
}
function dialogKeys(hits) {
  const all = [...cover.querySelectorAll("button")], at = Math.max(0, all.indexOf(document.activeElement));
  if (cover.hidden) return;
  if (hits.has("a")) return all[at].click();
  if (hits.has("start") && state === "paused") return resume();
  if (hits.has("b")) return quit();
  if (hits.has("left") || hits.has("right")) all[(at + 1) % all.length].focus();
}

// ---- the clock: 60 steps a second whatever the screen does --------------------
let last = performance.now(), owed = 0, beat = 0;
function frame(now) {
  requestAnimationFrame(frame);
  owed = Math.min(owed + now - last, 90); last = now;
  if (owed < 16) return;
  const c = controls();
  if (c.hits.has("mute")) { sound.quiet = !sound.quiet; store.set("arcade_quiet", sound.quiet); say.textContent = sound.quiet ? "Sound off" : "Sound on"; }
  const was_ = state;
  if (state === "menu") browse(c.hits);
  else if (state === "paused" || state === "over") dialogKeys(c.hits);
  else if (c.hits.has("start")) pause();
  for (let first = was_ === state; owed >= 16; first = false) {
    owed -= 1000 / 60; beat++;
    if (state === "menu") { if (!calm.matches && document.hasFocus()) for (const d of demos) { if (d.g.over) d.g = d.m.create(dice(beat)); const b = d.g.bot(); step(d.g, input(b.held, b.hits), true); } }
    else if (state === "play") { step(game, { held: c.held, hits: first ? c.hits : new Set(), x: c.x }); if (game.over) finish(); }
  }
  if (state === "menu") { if (!calm.matches && beat % 2 === 0) for (const d of demos) d.g.draw(d.el.getContext("2d")); }
  else {
    const g = screen.getContext("2d"); game.draw(g);
    write(g, `Score ${game.score}`, 5, 5, C.white); const high = `Best ${Math.max(scoreboard, game.score)}`; if (playing.info.id === "blocks") write(g, high, 5, 15, C.lilac); else write(g, high, 110, 5, C.lilac);
    if (sound.quiet) write(g, "Mute", 5, 231, C.grey);
  }
}
menu();
requestAnimationFrame(frame);
