// Original artwork, drawn as SVG: wordmark, keyboard, plug-in buttons and device pictures.
import { JACKS, KINDS, extraName } from "../core/extras.js";
import { KANA, LAYOUT } from "../data/keys.js";
import { s } from "./dom.js";

const U = 50;                                  // one key width in SVG units
const u = (n) => +(n * U).toFixed(2);
const KEY_TOP = 5.4, STRIP_Y = 4.57;
const JACK_X = Object.fromEntries(JACKS.map((j, i) => [j, 13 + i * 1.05]));
const SLOT_X = Object.fromEntries(JACKS.map((j, i) => [j, 0.375 + i * 4.9]));
const LANES = { Y: 3.0, X: 2.76, B: 2.52, A: 2.28 };        // cable heights that never cross
const SLOT_W = 4.55, SLOT_Y = 0.1, SLOT_H = 1.85;
const BUTTONS = { blue: "#2C7FD0", red: "#D8353B", green: "#55AE3A", yellow: "#F2B823" };
const ABXY = { X: "#2C7FD0", Y: "#55AE3A", A: "#D8353B", B: "#F2B823" };
const CONTROLS = { mode: [1.42, 0.4], volume: [2.52, 0.4], pair: [3.55, 0.33], star: [4.45, 0.33], profile: [5.35, 0.33], power: [18.75, 0.22] };

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const shade = (c, f) => `rgb(${rgb(c).map((v) => Math.round(Math.min(255, v * f))).join(" ")})`;
const light = (c) => { const [r, g, b] = rgb(c); return (r * 299 + g * 587 + b * 114) / 1000 > 140; };

const box = (x, y, w, hgt, r, fill, more = {}) => s("rect", { x: u(x), y: u(y), width: u(w), height: u(hgt), rx: u(r), fill, ...more });
const dot = (x, y, r, fill, more = {}) => s("circle", { cx: u(x), cy: u(y), r: u(r), fill, ...more });
const text = (x, y, value, size, fill, more = {}) => s("text", { x: u(x), y: u(y), "font-size": u(size), fill,
  "text-anchor": "middle", "dominant-baseline": "central", "font-weight": 700, ...more }, value);
const badge = (x, y, r = 0.16) => dot(x, y, r, "#7A4FB5", { stroke: "#fff", "stroke-width": 2.5 });
const ringBox = (x, y, w, hgt) => s("g", { class: "ring", fill: "none" }, box(x, y, w, hgt, 0.12, "none", { stroke: "#131019", "stroke-width": 10 }),
  box(x, y, w, hgt, 0.12, "none", { stroke: "#76B900", "stroke-width": 5.5 }));
const ringDot = (x, y, r) => s("g", { class: "ring", fill: "none" }, dot(x, y, r, "none", { stroke: "#131019", "stroke-width": 10 }),
  dot(x, y, r, "none", { stroke: "#76B900", "stroke-width": 5.5 }));

const paint = (extra, look) => BUTTONS[extra.colour] ?? (extra.colour.startsWith("#") ? extra.colour : look.button);
const widthOf = (extra) => ({ dual: 3.8, home1: 2.7, home2: 3.8 }[extra.kind] ?? 1.8);

/** Centre and radius of each button on one plugged-in extra. */
function spots(jack, extra) {
  const cx = SLOT_X[jack] + SLOT_W / 2, cy = SLOT_Y + SLOT_H / 2;
  const at = { dual: { B: [-0.9, 0, 0.7], A: [0.9, 0, 0.7] }, single: { press: [0, 0, 0.72] }, home1: { press: [0, -0.22, 0.52] }, home2: { 1: [-0.9, -0.22, 0.52], 2: [0.9, -0.22, 0.52] },
    stick: { up: [0, -0.62, 0.27], left: [-0.62, 0, 0.27], down: [0, 0.62, 0.27], right: [0.62, 0, 0.27] },
    abxy: { X: [0, -0.52, 0.33], Y: [-0.52, 0, 0.33], A: [0.52, 0, 0.33], B: [0, 0.52, 0.33] } }[extra.kind];
  return KINDS[extra.kind].controls.map((c) => [c, cx + at[c][0], cy + at[c][1], at[c][2]]);
}

function extraArt(jack, extra, look, part) {
  const cx = SLOT_X[jack] + SLOT_W / 2, cy = SLOT_Y + SLOT_H / 2, wide = widthOf(extra), own = KINDS[extra.kind].homemade;
  const shell = own ? "#3A3150" : extra.colour === "match" ? look.button_case : "#F1F0F2";
  const plain = paint(extra, look);
  const out = [box(cx - wide / 2, cy - 0.78, wide, 1.7, 0.3, shade(shell, 0.6)), box(cx - wide / 2, cy - 0.88, wide, 1.7, 0.3, shell),
    text(SLOT_X[jack] + 0.16, SLOT_Y + 0.25, jack, 0.34, "#B5AEC6", { class: "jack-name" })];
  if (own) out.push(text(cx, cy + 0.6, extraName(extra), 0.29, "#F1EEF7", { "font-weight": 500 }));
  if (extra.kind === "stick") out.push(dot(cx, cy, 0.34, shade(plain, 0.6)), dot(cx, cy - 0.05, 0.29, plain));
  for (const [control, x, y, r] of spots(jack, extra)) {
    let face;
    if (extra.kind === "stick") {
      const turn = { up: 0, right: 90, down: 180, left: 270 }[control];
      face = [dot(x, y, r, "transparent"), s("path", { d: "M0 -8 L9 6 L-9 6 Z", fill: light(shell) ? "#201C26" : "#F1EEF7",
        transform: `translate(${u(x)} ${u(y)}) rotate(${turn})` })];
    } else {
      const colour = extra.kind === "abxy" ? ABXY[control] : plain;
      face = [dot(x, y + 0.04, r, shade(colour, 0.65), { stroke: "#1A161F", "stroke-width": 2 }), dot(x, y - 0.03, r * 0.88, colour),
        control !== "press" && text(x, y - 0.03, control, r * 0.92, light(colour) ? "#201C26" : "#fff")];
    }
    out.push(part(`pad_${jack}_${control}`, [...face, ringDot(x, y, r)], () => badge(x + r * 0.75, y - r * 0.75, 0.13)));
  }
  return out;
}

/** One plug-in extra on its own, for the list of things to add. */
export const extraPicture = (kind, colour, look, label = "") => s("svg", { viewBox: `${u(0.72)} 0 ${u(3.86)} ${u(2.1)}`, "aria-hidden": "true" },
  extraArt("Y", { kind, colour, label }, look, (_, children) => s("g", {}, children)));

const cables = (extras, look) => Object.entries(extras).flatMap(([jack, extra]) => {
  const plugs = [jack, extra.second].filter(Boolean).sort((a, b) => JACKS.indexOf(a) - JACKS.indexOf(b));
  let colour = paint(extra, look);
  if (Math.max(...rgb(colour)) < 110) colour = "#8D849F";
  return plugs.map((plug, i) => {
    const from = SLOT_X[jack] + SLOT_W / 2 + (plugs.length === 1 ? 0 : [-0.3, 0.3][i]);
    return s("polyline", { points: [[from, 2.0], [from, LANES[plug]], [JACK_X[plug], LANES[plug]], [JACK_X[plug], 3.2]]
      .map((p) => p.map(u).join(",")).join(" "), fill: "none", stroke: colour, "stroke-width": 4.4, "stroke-linecap": "round", "stroke-dasharray": "0.01 9" });
  });
});

function controlArt(name, x, r, look, powered) {
  if (name === "power") return [dot(x, STRIP_Y, r, powered ? "#FF3B36" : "#5A2A2C", { stroke: "#17131C", "stroke-width": 3.5 })];
  const ink = light(look.knob) ? "#1D1A22" : "#F6F2EA";
  const line = (d) => s("path", { d, fill: "none", stroke: ink, "stroke-width": 3.8, "stroke-linecap": "round" });
  const mark = { mode: line("M0 -15 V2"), volume: line("M10.5 -10.5 L0 0"),
    pair: s("g", {}, line("M-4.5 -1.5 A6.4 6.4 0 0 1 4.5 -1.5"), line("M-8.5 -5.5 A12 12 0 0 1 8.5 -5.5"), s("circle", { cy: 4.5, r: 2, fill: ink })),
    star: s("path", { fill: ink, d: Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? 4.3 : 10;
      return `${i ? "L" : "M"}${(Math.sin(a) * q).toFixed(1)} ${(-Math.cos(a) * q).toFixed(1)}`; }).join("") + "Z" }),
    profile: s("path", { fill: ink, d: "M0 9 C-17 -3 -7 -13.5 0 -4.5 C7 -13.5 17 -3 0 9Z" }) }[name];
  return [dot(x, STRIP_Y, r, look.knob, { stroke: look.edge, "stroke-width": 2.5 }), s("g", { transform: `translate(${u(x)} ${u(STRIP_Y)})` }, mark)];
}

/** Little round minus beside a plugged-in extra. */
function minus(jack, extra, onremove) {
  const x = SLOT_X[jack] + SLOT_W / 2 + widthOf(extra) / 2 + 0.33, y = SLOT_Y + SLOT_H / 2, label = `Remove the ${extraName(extra)} from jack ${jack}`;
  return s("g", { role: "button", class: "minus", tabindex: 0, "data-id": `minus_${jack}`, "aria-label": label, onclick: () => onremove(jack),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onremove(jack); } } }, s("title", {}, label),
  dot(x, y, 0.33, "transparent"), dot(x, y, 0.25, "#2B2439", { stroke: "#B5AEC6", "stroke-width": 2.5 }), box(x - 0.12, y - 0.03, 0.24, 0.06, 0.02, "#F1EEF7"));
}

/** view: { look, extras, mapped: {id: label}, names: {id: name}, selected, profile, powered, onadd(jack), onremove(jack) }, onselect(id).
    Without onadd and onremove, the plug-in buttons can't be changed. */
export function keyboard(view, onselect) {
  const { look, extras, mapped, names } = view;
  const centres = [];
  const part = (id, children, mark, press = () => onselect(id)) => {
    id = String(id);
    const job = mapped[id], chosen = view.selected === id;
    const el = s("g", { role: "button", "data-id": id, class: chosen && "selected", "aria-pressed": String(chosen),
      tabindex: chosen || (!view.selected && id === "108") ? 0 : -1,
      "aria-label": names[id] + (job ? `: ${job}` : ""), onclick: press,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(); } } },
      s("title", {}, names[id] + (job ? `: ${job}` : "")), children, job && mark?.());
    centres.push(el);
    return el;
  };
  const slots = JACKS.map((j) => {
    const x = SLOT_X[j];
    if (extras[j]) return [extraArt(j, extras[j], look, part), view.onremove ? minus(j, extras[j], view.onremove) : []];
    const shared = JACKS.find((k) => extras[k]?.second === j), add = view.onadd && !shared;
    return part(`slot_${j}`, [box(x + 0.2, SLOT_Y + 0.12, SLOT_W - 0.4, SLOT_H - 0.24, 0.24, "transparent",
      { stroke: "#5E5478", "stroke-width": 2.5, "stroke-dasharray": "9 6" }),
      text(x + SLOT_W / 2, SLOT_Y + SLOT_H / 2, add ? `+  Add to jack ${j}` : `Jack ${j}: ${shared ? `shared with ${shared}` : "empty"}`, 0.33, "#B5AEC6", { "font-weight": 400 }),
      ringBox(x + 0.2, SLOT_Y + 0.12, SLOT_W - 0.4, SLOT_H - 0.24)], null, add ? () => view.onadd(j) : undefined);
  });
  const jacks = JACKS.map((j) => {
    const x = JACK_X[j], used = JACKS.some((k) => extras[k] && (k === j || extras[k].second === j));
    return part(`jack_${j}`, [box(x - 0.38, 3.3, 0.76, 0.6, 0.12, "#0B0910", { stroke: used ? "#76B900" : "#6E667F", "stroke-width": 3 }),
      dot(x, 3.54, 0.13, used ? "#76B900" : "#4A4260"), ringBox(x - 0.38, 3.3, 0.76, 0.76)]);
  });
  const stripInk = light(look.strip) ? "#201C26" : "#FBF7F0", caseInk = light(look.case) ? "#201C26" : "#FBF7F0";
  const keys = LAYOUT.map(([x, y, w, id, legend]) => {
    const kx = 0.875 + x, ky = KEY_TOP + y, special = look.special[id];
    const isF = id >= 0x3a && id <= 0x45, letter = legend.length === 1 && !special;
    let [face, ink] = special ?? (letter || isF || id === 0x2c ? [look.key, look.key_text] : [look.mod, look.mod_text]);
    if (isF && look.f_key && !special) face = look.f_key;
    const kana = look.kana && KANA[id];
    return part(id, [box(kx + 0.05, ky + 0.06, w - 0.1, 0.9, 0.12, shade(face, 0.62)), box(kx + 0.09, ky + 0.06, w - 0.18, 0.78, 0.12, face),
      kana ? [text(kx + 0.42, ky + 0.34, legend, 0.36, ink), text(kx + w - 0.36, ky + 0.61, kana, 0.27, look.kana, { "font-weight": 500, lang: "ja" })]
        : legend && text(kx + w / 2, ky + 0.46, legend, legend.length < 3 ? 0.36 : 0.25, ink),
      ringBox(kx + 0.07, ky + 0.05, w - 0.14, 0.9)], () => badge(kx + w - 0.16, ky + 0.14));
  });
  const svg = s("svg", { viewBox: `0 0 ${u(20)} ${u(12.45)}`, role: "group", "aria-label": "Keyboard. Use the arrow keys to move around, and Enter to choose." },
    cables(extras, look), slots, jacks,
    box(0.3, 4.0, 19.4, 8.25, 0.48, look.edge), box(0.3, 3.8, 19.4, 8.25, 0.48, look.case, { stroke: look.edge, "stroke-width": 2 }),
    JACKS.map((j) => text(JACK_X[j], 3.97, j, 0.31, caseInk)),
    box(6, 4.12, 13.32, 0.9, 0.12, look.strip),
    view.profile && text(6.35, STRIP_Y, `PROFILE  ${view.profile}`, 0.36, stripInk, { "text-anchor": "start" }),
    text(18.35, STRIP_Y, "POWER", 0.26, stripInk, { "text-anchor": "end" }),
    Object.entries(CONTROLS).map(([n, [x, r]]) => part(n, [...controlArt(n, x, r, look, view.powered), ringDot(x, STRIP_Y, r)])),
    box(0.68, KEY_TOP - 0.19, 18.64, 6.62, 0.12, look.well), keys);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const here = e.target.closest("[role=button]");
    if (!step || !here) return;
    e.preventDefault();
    const middle = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const [hx, hy] = middle(here), size = svg.getBoundingClientRect().width / 20;
    const best = centres.filter((el) => el !== here).map((el) => {
      const [x, y] = middle(el), dx = (x - hx) / size, dy = (y - hy) / size;
      const along = dx * step[0] + dy * step[1], across = Math.abs(step[0] ? dy : dx);
      return [along > 0.4 && across <= (step[0] ? 0.6 : 99) ? along + across * 2 : Infinity, el];
    }).sort((a, b) => a[0] - b[0])[0];
    if (best && best[0] < Infinity) onselect(best[1].dataset.id);
  });
  return svg;
}

const GLYPHS = { 8: "01110 10001 10001 01110 10001 10001 01110", B: "11110 10001 10001 11110 10001 10001 11110", i: "1 0 1 1 1 1 1",
  t: "010 010 111 010 010 010 011", R: "11110 10001 10001 11110 10100 10010 10001", e: "00000 00000 01110 10001 11111 10000 01110",
  d: "00001 00001 01101 10011 10001 10011 01101", o: "00000 00000 01110 10001 10001 10001 01110" };
export function wordmark() {
  let x = 0;
  const cells = [];
  [..."8BitRedo"].forEach((c, n) => {
    const rows = GLYPHS[c].split(" ");
    rows.forEach((line, y) => [...line].forEach((bit, i) => bit === "1" && cells.push([x + i, y, n < 4 ? "#F1EEF7" : "#76B900"])));
    x += rows[0].length + 1;
  });
  return s("svg", { viewBox: `0 0 ${x - 1} 7.5`, class: "wordmark", role: "img", "aria-label": "8BitRedo", "shape-rendering": "crispEdges" },
    cells.map(([cx, cy]) => s("rect", { x: cx, y: cy + 0.45, width: 1, height: 1, fill: "#513775" })),
    cells.map(([cx, cy, fill]) => s("rect", { x: cx, y: cy, width: 1, height: 1, fill })));
}

/** Simple drawing of a kind of device. */
export function picture(kind, look) {
  const r = (x, y, w, hgt, rx, fill, more) => s("rect", { x, y, width: w, height: hgt, rx, fill, ...more });
  const c = (x, y, rad, fill) => s("circle", { cx: x, cy: y, r: rad, fill });
  const line = { stroke: look ? look.edge : "#A888DB", "stroke-width": 2 }, body = look ? look.case : "#282235", grey = "#6B5B87", green = "#76B900", lilac = "#A888DB";
  const grid = (rows, cols, f) => Array.from({ length: rows * cols }, (_, i) => f(Math.floor(i / cols), i % cols));
  const draw = {
    keyboard: () => [r(16, 26, 136, 54, 6, body, line), grid(4, 12, (y, x) => !(y === 3 && x >= 3 && x <= 6) && r(23 + x * 10.3, 33 + y * 10.5, 8, 8, 1.5,
      y === 3 && (x === 8 || x === 9) ? (look ? (look.special[108] ?? [look.mod])[0] : green) : !look ? grey : x === 0 || x === 11 || y === 3 ? look.mod : look.key)),
      r(53.9, 64.5, 39, 8, 1.5, look ? (look.special[44] ?? [look.key])[0] : grey)],
    numpad: () => [r(56, 14, 56, 78, 6, body, line), grid(5, 4, (y, x) => r(62 + x * 11.5, 21 + y * 13.5, 9, 10.5, 1.5, y === 4 && x === 3 ? green : grey))],
    buttons: () => [r(28, 24, 112, 58, 12, body, line), c(57, 53, 21, "#60418A"), c(111, 53, 21, green)],
    controller: () => [s("path", { d: "M52 28H116C144 28 152 78 138 82C124 86 118 66 106 66H62C50 66 44 86 30 82C16 78 24 28 52 28Z", fill: body, ...line }),
      r(46, 38, 6, 18, 0, grey), r(40, 44, 18, 6, 0, grey), c(119, 39, 4, green), c(119, 55, 4, green), c(111, 47, 4, lilac), c(127, 47, 4, lilac)],
    arcade: () => [r(18, 30, 132, 54, 8, body, line), c(48, 58, 15, grey), c(48, 55, 10, lilac), grid(2, 4, (y, x) => c(80 + x * 17, 49 + y * 19, 6.5, y ? lilac : green))],
    mouse: () => [r(58, 14, 52, 78, 20, body, line), s("path", { d: "M58 46H110M84 14V46", ...line }), r(80, 22, 8, 16, 4, green)],
    adapter: () => [r(38, 36, 64, 34, 7, body, line), r(102, 42, 24, 22, 0, body, line), c(54, 53, 4, green), r(108, 46, 5, 5, 0, lilac), r(108, 55, 5, 5, 0, lilac)],
  };
  return s("svg", { viewBox: "0 0 168 104", class: "picture", role: "img", "aria-label": `Drawing of a ${kind}` }, draw[kind]());
}
