// A drawing of each model: its shape, layout and a colour it comes in. Our own artwork, with no logos or edition designs.
import { s } from "./dom.js";

// ---- shading -------------------------------------------------------------
let defs = [], count = 0;
const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Blends towards white (t above 0) or black (below 0). */
export const tint = (hex, t) => `#${parse(hex).map((v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)).toString(16).padStart(2, "0")).join("")}`;
const bright = (hex) => { const [r, g, b] = parse(hex); return r * 0.3 + g * 0.59 + b * 0.11; };
const gradient = (kind, props, stops) => {
  const id = `shade${++count}`;
  defs.push(s(kind, { id, ...props }, stops.map(([offset, colour, opacity]) => s("stop", { offset, "stop-color": colour, "stop-opacity": opacity }))));
  return `url(#${id})`;
};
/** Light at the top, darker at the bottom. */
export const lit = (hex, up = 0.2, down = -0.28) => gradient("linearGradient", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, tint(hex, up)], [0.45, hex], [1, tint(hex, down)]]);
/** A rounded button, lit from the top left. */
export const dome = (hex, up = 0.32, down = -0.3) => gradient("radialGradient", { cx: 0.38, cy: 0.3, r: 0.8 }, [[0, tint(hex, up)], [0.5, hex], [1, tint(hex, down)]]);
/** A hollow, such as a stick's thumb rest. */
export const dish = (hex) => gradient("radialGradient", { cx: 0.5, cy: 0.62, r: 0.62 }, [[0, tint(hex, 0.14)], [0.7, hex], [1, tint(hex, -0.4)]]);
/** Runs work and returns its shapes with the shading they need. */
export function shaded(work) {
  defs = [];
  const shapes = work();
  const out = [s("defs", {}, defs), shapes];
  defs = [];
  return out;
}

const r = (x, y, w, h, rx, fill, more) => s("rect", { x, y, width: w, height: h, rx, fill, ...more });
const c = (x, y, rad, fill, more) => s("circle", { cx: x, cy: y, r: rad, fill, ...more });
const path = (d, fill, more) => s("path", { d, fill, ...more });
const line = (d, stroke, width, more) => path(d, "none", { stroke, "stroke-width": width, "stroke-linecap": "round", ...more });
const word = (x, y, text, size, fill) => s("text", { x, y: y + size * 0.36, "font-size": size, "font-weight": 700, "text-anchor": "middle", fill }, text);
const DARK = "#2C2C31", INK = "#141418", STEEL = "#9897A1", LED = "#8CE000";
export const trim = (hex) => ({ stroke: tint(hex, bright(hex) > 150 ? -0.38 : 0.34), "stroke-width": 0.7 });
const ground = (y = 98, w = 58) => s("ellipse", { cx: 84, cy: y, rx: w, ry: 3.4, fill: gradient("radialGradient", {}, [[0, "#000000", 0.6], [1, "#000000", 0]]) });

/** Builds a symmetrical outline from its right-hand half: a start point on the centre line, then curves. */
function outline([x0, y0], curves) {
  const flip = ([x, y]) => [168 - x, y], right = curves.map((k) => `C${k.map((p) => p.join(" ")).join(" ")}`).join("");
  const ends = [[x0, y0], ...curves.map((k) => k[2])];
  const left = curves.map((k, i) => [flip(k[1]), flip(k[0]), flip(ends[i])]).reverse().map((k) => `C${k.map((p) => p.join(" ")).join(" ")}`).join("");
  return `M${x0} ${y0}${right}${left}Z`;
}
export const ULTIMATE = outline([84, 20.5], [[[95, 20.5], [103, 19.5], [112, 19.5]], [[124, 19.5], [130.5, 25], [134.5, 37]], [[139, 50], [143.5, 66], [143.5, 78]], [[143.5, 88], [139.5, 93.5], [133, 93.5]],
  [[126.5, 93.5], [123.5, 87], [119.5, 80]], [[115.5, 73], [111, 70.5], [103, 70.5]], [[96, 70.5], [91, 70.5], [84, 70.5]]]);
const PRO = outline([84, 20], [[[98, 20], [112, 18.5], [122, 18.5]], [[137, 18.5], [144.5, 27], [147.5, 42]], [[150.5, 57], [152, 68], [150.5, 79]], [[149, 89], [143, 94.5], [136, 93]],
  [[128.5, 91], [127, 82], [121.5, 76.5]], [[116, 71.5], [111, 73.5], [102, 73]], [[95, 72.5], [91, 70], [84, 70]]]);
const CUBE = outline([84, 17], [[[101, 17], [113, 18], [123, 22]], [[138, 28], [145, 44], [148, 62]], [[150.5, 78], [148, 94], [140, 94.5]], [[132.5, 95], [130, 85], [124.5, 78]], [[118, 86], [105, 88], [97, 80.5]], [[92, 75.5], [90, 70.5], [84, 70.5]]]);
const SIX = outline([84, 28], [[[99, 28], [111, 21], [125, 23]], [[144, 26], [153, 46], [150.5, 63]], [[148, 80], [134, 85.5], [123.5, 77]], [[113, 68.5], [100, 67.5], [84, 67.5]]]);

/** A moulded plastic body: shading, a soft highlight along the top and a neat edge. */
export const shell = (d, hex) => [path(d, lit(hex, 0.16, -0.32), trim(hex)),
  s("g", { transform: "translate(84 52) scale(.955 .94) translate(-84 -52)" }, path(d, "none", { stroke: gradient("linearGradient", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#FFFFFF", 0.42], [0.3, "#FFFFFF", 0.05], [1, "#FFFFFF", 0]]), "stroke-width": 1.3 }))];
const block = (x, y, w, h, rx, hex, up, down) => [r(x, y, w, h, rx, lit(hex, up, down), trim(hex)), r(x + 1.1, y + 1.1, w - 2.2, h - 2.2, Math.max(0, rx - 1), "none", { stroke: "#fff", "stroke-opacity": 0.14, "stroke-width": 0.7 })];

// ---- controls ------------------------------------------------------------
export const stickWell = (x, y, ring, size = 8) => [ring && [c(x, y, size + 2.6, ring, { "fill-opacity": 0.16 }), c(x, y, size + 1.3, ring, { "fill-opacity": 0.3 })],
  c(x, y, size + 0.5, "#000", { "fill-opacity": 0.35 }), c(x, y, size, ring ? lit(ring, 0.3, -0.1) : lit("#34333B", 0.2, -0.4)), c(x, y, size - 1.3, INK)];
export const stickCap = (x, y, cap = "#4C4B55", size = 8) => [c(x + 0.1, y + 0.5, size - 2.2, "#000", { "fill-opacity": 0.5 }), c(x, y, size - 2.3, dome(cap, 0.24, -0.35)), c(x, y, size - 3.7, dish(cap)),
  line(`M${x - size * 0.42} ${y - size * 0.44}A${size * 0.62} ${size * 0.62} 0 0 1 ${x + size * 0.3} ${y - size * 0.54}`, "#fff", 0.5, { "stroke-opacity": 0.45 })];
const stick = (x, y, { ring, cap } = {}, size = 8) => [stickWell(x, y, ring, size), stickCap(x, y, cap, size)];
const crossPath = (x, y, a, b, q = 1) => `M${x - b + q} ${y - a}h${2 * (b - q)}q${q} 0 ${q} ${q}v${a - b - q}h${a - b - q}q${q} 0 ${q} ${q}v${2 * (b - q)}q0 ${q} ${-q} ${q}h${-(a - b - q)}v${a - b - q}q0 ${q} ${-q} ${q}h${-2 * (b - q)}q${-q} 0 ${-q} ${-q}v${-(a - b - q)}h${-(a - b - q)}q${-q} 0 ${-q} ${-q}v${-2 * (b - q)}q0 ${-q} ${q} ${-q}h${a - b - q}v${-(a - b - q)}q0 ${-q} ${q} ${-q}Z`;
export const cross = (x, y, hex, a = 7.4, b = 2.6) => [c(x, y, a + 1.5, "#000", { "fill-opacity": 0.13 }), path(crossPath(x, y + 0.8, a, b), "#000", { "fill-opacity": 0.45 }), path(crossPath(x, y, a, b), lit(hex, 0.26, -0.24)), c(x, y, b * 0.62, dish(hex)),
  [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => c(x + dx * (a - 2), y + dy * (a - 2), 0.45, "#fff", { "fill-opacity": 0.5 }))];
export const knob = (x, y, size, hex, letter, ink) => [c(x, y + size * 0.17, size * 1.05, "#000", { "fill-opacity": 0.42 }), c(x, y, size, dome(hex)), letter && word(x, y, letter, size * 1.12, ink ?? (bright(hex) > 145 ? "#2B2A31" : "#FFFFFF"))];
const dotty = (x, y, size, hex) => [c(x, y + 0.35, size + 0.2, "#000", { "fill-opacity": 0.35 }), c(x, y, size, dome(hex, 0.25, -0.25))];
const pill = (x, y, w, h, hex) => [r(x, y + 0.5, w, h, h / 2, "#000", { "fill-opacity": 0.4 }), r(x, y, w, h, h / 2, lit(hex, 0.25, -0.25))];
const COLOURED = ["#D9A520", "#CF3F3A", "#469A3E", "#3A74C6"];
/** Four buttons: top, right, bottom, left. names is their lettering in that order. */
const face = (x, y, tones, { gap = 6.8, size = 3.7, names = "YBAX", ink } = {}) => [[0, -gap], [gap, 0], [0, gap], [-gap, 0]].map(([dx, dy], i) => knob(x + dx, y + dy, size, Array.isArray(tones) ? tones[i] : tones, names[i], ink));
const NINTENDO = "XABY";
const small = (body) => (bright(body) > 120 ? tint(body, -0.34) : tint(body, 0.26));
const cable = (y = 20) => [line(`M84 ${y}V-2`, "#0B0B0E", 3.4), line(`M83.4 ${y}V-2`, "#5B5A64", 0.8), r(80.6, y - 8, 6.8, 9, 1.6, lit("#3A3942"), { stroke: "#5B5A64", "stroke-width": 0.5 })];
const dongle = (hex) => [r(152.6, 6, 6.8, 7, 0.8, lit("#C9C8D0")), r(154, 8, 1.3, 1.6, 0, INK), r(156.8, 8, 1.3, 1.6, 0, INK), block(151, 12.4, 10, 14, 1.8, hex), c(156, 23, 0.8, LED)];
/** Bumpers and triggers, tucked behind the body. */
const shoulders = (hex, x = 0, y = 0) => [[1, 0], [-1, 168]].map(([k, at]) => s("g", { transform: `matrix(${k} 0 0 1 ${at} ${y})` },
  path(`M${104 + x} 22L${105.5 + x} 15.5Q${106 + x} 13.4 ${108.5 + x} 13.1C${116 + x} 12.4 ${123 + x} 14 ${127.5 + x} 19.5L${131 + x} 25Z`, lit(tint(hex, -0.34), 0.2, -0.2), trim(tint(hex, -0.2))),
  path(`M${95 + x} 23L${96.6 + x} 18.6Q${97.2 + x} 17.2 ${99 + x} 17.1C${109 + x} 16.6 ${119 + x} 16.6 ${126 + x} 20.2C${130 + x} 22.4 ${132.6 + x} 26 ${134 + x} 31L${126 + x} 34Z`, lit(hex, 0.28, -0.25), trim(hex))));
const dock = (hex) => [path("M59 68C55 68 53 69.5 51 73L38.5 95Q37 98 40.5 98H127.5Q131 98 129.5 95L117 73C115 69.5 113 68 109 68Z", lit(hex, 0.05, -0.4), trim(hex)), line("M55 75.5C56.5 73.4 58 73 61 73H107C110 73 111.5 73.4 113 75.5", "#fff", 0.6, { "stroke-opacity": 0.25 }), r(80, 90, 8, 1.5, 0.75, "#fff", { "fill-opacity": 0.3 })];

/** An Xbox-style pad, sticks offset. */
function offset(hex, o = {}) {
  const k = o.small ?? small(hex), all = [o.dock ? ground(98.5, 62) : ground(95), o.cable && cable(), o.dongle && dongle(o.dongle === true ? hex : o.dongle), o.dock && dock(hex), shoulders(o.shoulders ?? tint(hex, -0.12)), shell(ULTIMATE, hex),
    stick(55, 36, o), stick(100.5, 54, o), cross(68, 54, o.pad ?? DARK), face(114, 36, o.face ?? "#3B3A42", { names: o.names, ink: o.ink }),
    c(84, 28, 4.3, "#000", { "fill-opacity": 0.22 }), knob(84, 28, 3.6, o.home ?? k), dotty(73, 28.5, 1.9, k), dotty(95, 28.5, 1.9, k), o.extra && [dotty(78, 37.5, 1.8, k), dotty(90, 37.5, 1.8, k)], !o.extra && pill(80.6, 37, 6.8, 2.6, k),
    [47, 50.2, 53.4].map((y) => c(84, y, 0.6, y === 47 ? LED : k))];
  return o.mini ? [ground(92, 48), o.cable && cable(28), s("g", { transform: "translate(84 58) scale(.84) translate(-84 -58)" }, all.slice(3))] : all;
}
/** A pad with both sticks at the bottom. */
function level(hex, o = {}) {
  const k = o.small ?? small(hex), dy = o.pill ? 5 : 0, d = o.pill ? "M42 24H126A28 28 0 0 1 126 80H42A28 28 0 0 1 42 24Z" : PRO;
  return [o.dock ? ground(98.5, 66) : ground(o.pill ? 85 : 96, 64), o.cable && cable(), o.dongle && dongle(hex), o.dock && s("g", { transform: "translate(84 0) scale(1.12 1) translate(-84 0)" }, dock(hex)), shoulders(o.shoulders ?? tint(hex, -0.2), o.pill ? 0 : 6, o.pill ? 5 : -0.5), shell(d, hex),
    o.pill && c(123, 44, 14.5, "#000", { "fill-opacity": 0.1 }), cross(45, 39 + dy, o.pad ?? DARK, 8.2, 2.9), face(123, 39 + dy, o.face ?? "#3B3A42", { gap: 7.4, size: 4, names: o.names ?? NINTENDO, ink: o.ink }), stick(66, 59 + dy * 0.9, o, 8.4), stick(102, 59 + dy * 0.9, o, 8.4),
    o.home ? [knob(84, 31 + dy, 4, o.home), dotty(74.5, 36 + dy, 1.9, k), dotty(93.5, 36 + dy, 1.9, k), pill(80.6, 40 + dy, 6.8, 2.4, k)] : [pill(70.5, 34.5 + dy, 11.4, 4.2, k), pill(86.1, 34.5 + dy, 11.4, 4.2, k), [80, 82.7, 85.3, 88].map((x, i) => c(x, 45 + dy, 0.6, i ? k : LED))],
    !o.pill && [dotty(35.5, 60, 2.1, k), dotty(132.5, 60, 2.1, k)]];
}

// ---- keyboards -----------------------------------------------------------
const cap = (x, y, w, h, hex, base) => [r(x, y, w, h, 1.1, base ?? tint(hex, -0.38)), r(x + 0.45, y + 0.2, w - 0.9, h - 1.3, 0.9, hex), line(`M${x + 1.2} ${y + 0.65}H${x + w - 1.2}`, "#fff", 0.35, { "stroke-opacity": 0.35 })];
const MAIN = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]];
const dial = (x, y, hex) => [c(x, y + 0.5, 3.3, "#000", { "fill-opacity": 0.45 }), c(x, y, 3.1, dome(hex)), c(x, y, 2, lit(hex, -0.05, 0.12)), line(`M${x} ${y - 2.5}V${y - 0.6}`, INK, 0.8)];
function board(o) {
  const { wide = 150, body, key, mod, accent, nav = true, pad = false, rows = true, knobs = 2 } = o, x = (168 - wide) / 2, high = rows ? 66 : 58, y = (102 - high) / 2;
  const cols = 15 + (nav ? 3.35 : 1.25) + (pad ? 4.3 : 0), unit = (wide - 9) / cols, step = rows ? 7.6 : 7.9, top = y + (rows ? 22.6 : 14.4), left = x + 4.5, nx = left + 15.3 * unit, out = [];
  const put = (kx, ky, n, hex) => out.push(cap(left + kx * unit + 0.2, ky, n * unit - 0.4, step - 0.5, hex));
  if (rows) { const fy = y + 13.6; put(0, fy, 1, o.esc ?? mod); [2, 3, 4, 5, 6.5, 7.5, 8.5, 9.5, 11, 12, 13, 14].forEach((k) => put(k, fy, 1, key)); if (nav) [0, 1, 2].forEach((k) => put(15.3 + k, fy, 1, mod)); if (pad) [0, 1, 2, 3].forEach((k) => put(18.6 + k, fy, 1, mod)); }
  MAIN.forEach((row, j) => { let kx = 0; row.forEach((n, i) => { const last = i === row.length - 1; put(kx, top + j * step, n, o.small && j === 4 && (i === 5 || i === 6) ? o.small : j === 2 && last && accent ? accent : (i === 0 && j > 0) || last || (j === 4 && i !== 3) ? mod : key); kx += n; }); });
  if (nav) { [0, 1].forEach((j) => [0, 1, 2].forEach((i) => put(15.3 + i, top + j * step, 1, mod))); [[1, 3], [0, 4], [1, 4], [2, 4]].forEach(([i, j]) => put(15.3 + i, top + j * step, 1, o.arrows ?? accent ?? mod)); } else [0, 1, 2, 3, 4].forEach((j) => put(15.2, top + j * step, 1, j === 4 ? accent ?? mod : mod));
  if (pad) [0, 1, 2, 3, 4].forEach((j) => [0, 1, 2, 3].forEach((i) => put(18.6 + i, top + j * step, 1, i === 3 ? (j === 4 ? accent : mod) : key)));
  return [ground(y + high + 2, wide / 2.1), r(x, y + 2, wide, high, 5, tint(body, -0.5)), block(x, y, wide, high, 5, body, 0.18, -0.12), r(left - 1.4, rows ? y + 12.4 : top - 1.3, wide - 6.2, y + high - 3 - (rows ? y + 12.4 : top - 1.3), 2, tint(body, -0.55), { "fill-opacity": 0.75 }),
    Array.from({ length: knobs }, (_, i) => dial(x + 8.6 + i * 7.6, y + 7, o.knob ?? STEEL)), r(x + 8 + knobs * 7.6, y + 4.4, wide - 26 - knobs * 7.6, 5, 1, lit(o.strip ?? "#26252B", 0.12, -0.3)), c(x + wide - 8, y + 7, 1.9, "#000", { "fill-opacity": 0.4 }), c(x + wide - 8, y + 7, 1.3, dome(o.light ?? "#F0443A")), nx && out];
}

// ---- arcade --------------------------------------------------------------
function arcade(body, panel, o = {}) {
  const press = (x, y, size, hex) => [c(x, y + 0.6, size + 0.9, "#000", { "fill-opacity": 0.5 }), c(x, y, size + 0.7, lit(tint(hex, -0.35), 0.2, -0.3)), o.outline ? [c(x, y, size, hex), c(x, y, size - 1.1, lit("#2B2B31", 0.1, -0.3))] : [c(x, y, size - 0.4, dome(hex)), c(x, y, size - 1.8, dish(hex))]];
  const a = o.button, grid = [[92, 47], [104, 42.5], [116.5, 41.5], [129, 42.5], [94.5, 59.5], [106.5, 55], [119, 54], [131.5, 55]], high = o.rest ? 71 : 77;
  return [ground(97, 70), o.rest && block(15, 85, 138, 10, 3.5, tint(body, -0.06)), r(15, 15, 138, high, 5, tint(body, -0.5)), block(15, 12, 138, high, 5, body, 0.16, -0.16),
    o.stick ? [block(66, 31, 80, 38, 2.5, panel, 0.06, -0.2), c(41, 50, 18, lit(panel, 0.08, -0.2), trim(panel)), c(41, 50, 10, "#000", { "fill-opacity": 0.5 }), c(41, 50, 8.6, dome(o.ball ?? a)), line("M36.5 46.5A6 6 0 0 1 41 43.6", "#fff", 1, { "stroke-opacity": 0.55 }), press(130, 21.5, 4, a), press(142, 21.5, 4, a), line("M22 80H146", "#000", 0.7, { "stroke-opacity": 0.35 })]
      : [block(21, 27, 126, high - 21, 2.5, panel, 0.06, -0.25), [[37, 46], [49.5, 45], [61.5, 49], [77, 69]].map(([x, y], i) => press(x, y, i === 3 ? 6.6 : 5, o.left ?? a)), [[28, 54], [57, 60], [93, 72.5]].map(([x, y]) => press(x, y, 3.6, o.extra ?? "#55545F"))],
    (o.stick ? grid.map(([x, y]) => [x - 10, y + 0.5]) : grid).map(([x, y]) => press(x, y, 5.2, a)), (o.top ?? []).map((hex, i) => dotty(23 + i * 6.6, 19.6, 2.2, hex)), !o.stick && [113, 121, 129, 137].map((x) => pill(x, 18.2, 6, 2.8, small(body)))];
}
const usb = (y) => [r(75, y, 18, 18, 1.2, lit("#CFCED6", 0.2, -0.25), { stroke: "#77767F", "stroke-width": 0.5 }), r(78.5, y + 4, 3.6, 4, 0.4, "#3B3A42"), r(85.9, y + 4, 3.6, 4, 0.4, "#3B3A42")];
/** A USB stick shaped like a little brick wall. */
function bricks(hex, more) {
  const rows = [[20, 20], [12, 16, 12], [20, 20], [12, 16, 12], [20, 20]], out = [];
  rows.forEach((row, j) => { let x = 64; row.forEach((w) => { out.push(r(x + 0.4, 25 + j * 13.4, w - 0.8, 12.5, 0.9, lit(hex, 0.16, -0.18)), line(`M${x + 1.6} ${26 + j * 13.4}H${x + w - 1.6}`, "#fff", 0.45, { "stroke-opacity": 0.3 })); x += w; }); });
  return [ground(95, 26), usb(8), r(63.4, 24.4, 41.2, 68, 1.6, tint(hex, -0.6)), out, more];
}
function sixtyFour(hex, o) {
  const k = small(hex), yellow = "#E2AE22";
  return [ground(95), o.dongle && dongle(hex), shoulders(tint(hex, -0.14)), shell(ULTIMATE, hex), path("M55 25.5L62.4 28.6L65.5 36L62.4 43.4L55 46.5L47.6 43.4L44.5 36L47.6 28.6Z", lit(tint(hex, -0.3), 0.1, -0.2), trim(hex)), c(55, 36, 6.2, dome("#8E8D97")), c(55, 36, 4.2, dish("#8E8D97")),
    cross(68, 55, "#4C4B55"), knob(84, 35, 4.4, "#C8433D"), dotty(75, 27, 1.9, k), dotty(93, 27, 1.9, k), dotty(84, 46, 1.6, k), [[119, 28.5, "▲"], [125, 34.5, "▶"], [119, 40.5, "▼"], [113, 34.5, "◀"]].map(([x, y]) => knob(x, y, 3, yellow)), knob(103, 42, 4.4, "#3A74C6", "B"), knob(113, 52.5, 4.4, "#469A3E", "A")];
}

// ---- every model ---------------------------------------------------------
const LIME = { body: "#7CC52E", o: { ring: "#F2C230", cap: "#6F7173", pad: "#55575A", face: "#4B4D4F", ink: "#C2F27C" } };
const U2 = { lime: LIME, purple: { body: "#4E3180", o: { ring: "#B98BFF", ink: "#fff", face: COLOURED } }, black: { body: "#303036", o: { ring: "#7FD6FF", face: COLOURED } }, white: { body: "#E2E1E7", o: { ring: "#FFA24D", face: COLOURED } } };
export const DRAWINGS = {
  "retro-keyboard": (look) => board({ body: look.case, key: look.key, mod: look.mod, strip: look.strip, accent: look.mod, arrows: (look.special[80] ?? [look.mod])[0], small: (look.special[108] ?? [look.mod])[0], esc: (look.special[41] ?? [look.mod])[0] }),
  "retro-keyboard-s": () => board({ body: "#D9D5CA", key: "#F3F1EA", mod: "#A3A1AF", accent: "#5C74BE", strip: "#5C74BE" }),
  "retro-87": () => board({ body: "#5B7034", key: "#7B9150", mod: "#4C612B", accent: "#E3B62C", esc: "#E3B62C", knobs: 4 }),
  "retro-108": () => board({ wide: 162, body: "#DAD6CB", key: "#F3F1EA", mod: "#8785A0", accent: "#BC3D3B", esc: "#BC3D3B", pad: true }),
  "retro-68": () => board({ wide: 138, body: "#DAD6CB", key: "#F3F1EA", mod: "#8785A0", accent: "#BC3D3B", nav: false, rows: false, knobs: 4, knob: "#B0453F" }),
  "retro-18": () => [ground(97, 34), r(52, 7, 64, 90, 6, "#7D7B74"), block(52, 4, 64, 90, 6, "#DEDBD2", 0.3, -0.1), dial(60.5, 13, STEEL), dial(70, 13, "#ECEAE3"), dial(79.5, 13, "#ECEAE3"), knob(105, 13, 4, "#3A74C6"), r(58, 21, 52, 14, 1.8, lit("#232228", 0.1, -0.4), { stroke: "#8C8980", "stroke-width": 0.5 }), word(98, 28, "888", 8.5, "#C9F0D2"),
    Array.from({ length: 20 }, (_, i) => cap(58.4 + (i % 4) * 12.9, 39 + Math.floor(i / 4) * 10.6, 12.2, 9.9, i % 4 === 3 ? "#8F8DA0" : i < 4 ? "#C4C1B8" : "#F5F3EC"))],
  "wireless-super-buttons": () => [ground(84, 62), r(18, 27, 132, 56, 12, "#8E8A7E"), block(18, 23, 132, 56, 12, "#DEDACF", 0.3, -0.1), [52, 116].map((x) => [c(x, 52, 23.5, "#000", { "fill-opacity": 0.16 }), c(x, 53, 21.5, "#6E1B1A"), c(x, 50.5, 21, lit("#A92E2B", 0.1, -0.35)), c(x, 49.5, 18.6, dome("#CC3F3A", 0.35, -0.12)), line(`M${x - 11} 41A14 14 0 0 1 ${x + 2} 35.4`, "#fff", 1.4, { "stroke-opacity": 0.4 })]), c(84, 33, 1.7, dome(LED)), pill(79, 67, 10, 3, "#A5A195")],

  "ultimate-2-wireless": (tone) => { const { body, o } = U2[tone] ?? LIME; return offset(body, { ...o, dock: true, dongle: true, extra: true, home: "#F4F4F6" }); },
  "ultimate-2-bluetooth": () => offset("#303036", { dock: true, extra: true, ring: "#7FD6FF", home: "#F4F4F6", names: NINTENDO }),
  "pro-3": () => level("#A9ACB3", { dock: true, names: NINTENDO, face: ["#4B4A53", "#4B4A53", "#4B4A53", "#4B4A53"], ink: "#D7D9DE" }),
  "ultimate-2c-wireless": () => offset("#34363A", { dongle: true, extra: true, ring: "#63C53B", face: "#4EA82D" }),
  "ultimate-2c-bluetooth": () => offset("#4F5B8A", { extra: true, cap: "#6C78A6", pad: "#6C78A6", face: "#6C78A6", names: NINTENDO }),
  "ultimate-2c-wired": () => offset("#B9E2C9", { cable: true, extra: true, cap: "#86B79C", pad: "#79AA8F", face: "#8CC0A4", ink: "#3C5F4C" }),
  "ultimate-3c": () => offset("#AECBF0", { shoulders: "#7D9FDC", cap: "#8CAEE4", pad: "#7D9FDC", face: "#8CAEE4", ink: "#2F4A7C", names: NINTENDO }),
  "ultimate-3c-plus": () => offset("#2D2D32", { shoulders: "#C9C9CF", dongle: true, extra: true, ring: "#A6A5AE" }),
  "sn30-pro-24g": () => level("#C3C8C9", { pill: true, dongle: true, face: "#69B4B4", pad: "#7DA06F", ink: "#1E4C4C" }),
  "gc-bluetooth": () => [ground(96), shoulders("#4F55B4", 0, -2), shell(CUBE, "#E98B3C"), c(47, 40, 10.5, lit("#A95F22", 0, -0.3)), c(47, 40, 8.2, INK), c(47, 40, 7, dome("#C2C1C9")), c(47, 40, 4.6, dish("#C2C1C9")), cross(65, 65, "#C2C1C9", 7.6, 2.6), c(104, 65, 9.6, lit("#A95F22", 0, -0.3)), c(104, 65, 7.6, INK), knob(104, 65, 6.4, "#F0C42B", "C", "#6B520A"),
    knob(117, 41, 6.6, "#2F9F8B", "A"), knob(105.6, 48.6, 3.9, "#CF3F3A", "B"), s("g", { transform: "rotate(14 128 41)" }, pill(126, 34, 5, 13, "#C2C1C9")), s("g", { transform: "rotate(-12 115 29)" }, pill(108.5, 27, 13, 5, "#C2C1C9")), knob(84, 27, 3.8, DARK), dotty(84, 43, 2.3, "#C2C1C9")],
  "64-bluetooth": () => sixtyFour("#E9E9EC", {}), "64-24g": () => sixtyFour("#74777F", { dongle: true }),
  "ultimate-mobile": () => [ground(86, 66), r(48, 30, 72, 44, 3, lit("#101014", 0.12, -0.2), { stroke: "#64636E", "stroke-width": 0.8 }), path("M52 32L78 32L58 72H52Z", "#fff", { "fill-opacity": 0.05 }), [["M50 25H33C21.5 25 17.5 38 15.5 57C13.8 75 19 83.5 27 81C34.5 78.6 37 76.5 50 76.5Z"], ["M118 25H135C146.5 25 150.5 38 152.5 57C154.2 75 149 83.5 141 81C133.5 78.6 131 76.5 118 76.5Z"]].map(([d]) => [path(d, lit("#34343A", 0.2, -0.3), trim("#34343A"))]),
    line("M23 36C25 30 29 27.4 35 27.4H47", "#fff", 0.8, { "stroke-opacity": 0.3 }), line("M145 36C143 30 139 27.4 133 27.4H121", "#fff", 0.8, { "stroke-opacity": 0.3 }), stick(35, 41, {}, 7), cross(38.5, 60, "#5A5963", 6.2, 2.2), face(133, 41, COLOURED, { gap: 5.4, size: 2.9 }), stick(129.5, 60, {}, 7), dotty(46, 31, 1.4, "#77767F"), dotty(122, 31, 1.4, "#77767F"), dotty(46, 71, 1.4, "#77767F"), dotty(122, 71, 1.4, "#77767F")],
  "flippad": () => [ground(98, 34), block(63, 80, 42, 16, 2, "#26262B"), r(63, 83, 42, 2.4, 0, "#000", { "fill-opacity": 0.4 }), pill(70, 89, 28, 3, "#4B4A53"), r(46, 9, 76, 74, 10, "#17171B"), block(46, 6, 76, 74, 10, "#3B3B42", 0.18, -0.2), [[56, 16], [69, 14.5], [99, 14.5], [112, 16]].map(([x, y]) => pill(x - 4.4, y - 2, 8.8, 4, "#55545F")),
    cross(65, 38, "#66656F", 9.6, 3.4), face(103, 38, "#66656F", { gap: 8.2, size: 4.7, names: "XBAY" }), dotty(56, 66, 3, "#55545F"), dotty(112, 66, 3, "#55545F"), pill(72, 64, 10, 3.8, "#66656F"), pill(86, 64, 10, 3.8, "#66656F")],
  "micro": () => [ground(86, 56), [[36, 1], [102, 1]].map(([x]) => r(x, 20, 30, 12, 4, lit("#418F34", 0.2, -0.2), trim("#418F34"))), r(26, 28, 116, 56, 12, "#2F6B25"), block(26, 25, 116, 56, 12, "#62C24C", 0.2, -0.14), cross(51, 53, "#F4F4F4", 11.4, 3.9), face(117, 53, "#F4F4F4", { gap: 9.6, size: 5, names: NINTENDO }), [[77, 40, "–"], [91, 40, "+"], [77, 66, ""], [91, 66, ""]].map(([x, y, t]) => knob(x, y, 3, "#418F34", t)), c(84, 53, 0.9, LED)],

  "ultimate-3-xbox": () => offset("#C9BFEA", { dock: true, extra: true, home: DARK, cap: "#A497D4", pad: "#A497D4", ring: "#F3DFAE", face: "#A497D4", ink: "#3E3370" }),
  "ultimate-3e-xbox": () => offset("#29292E", { dock: true, extra: true, home: "#F4F4F6", ring: "#9A6BF0", pad: "#8C8B95" }),
  "ultimate-3mode-xbox": () => offset("#EEEEF1", { dock: true, home: DARK, face: COLOURED }),
  "ultimate-wired-xbox": () => offset("#EEEEF1", { cable: true, home: DARK, face: COLOURED }),
  "ultimate-mini-xbox": () => offset("#CFEAD2", { mini: true, cable: true, home: DARK, ring: "#6FCF97", cap: "#6FBE8E", pad: "#6DB46C", face: "#79C772", ink: "#1F4E22" }),
  "ultimate-c-xbox": () => offset("#3F4048", { cable: true, home: "#F4F4F6", ring: "#45C5D8" }),
  "pro-2-wired-xbox": () => level("#313137", { cable: true, home: "#F4F4F6", face: COLOURED, names: "YBAX" }),
  "lite-se-xbox": () => [ground(93, 68), r(15, 17, 138, 74, 13, "#A9A9B1"), block(15, 14, 138, 74, 13, "#F0F0F3", 0.4, -0.1), face(37, 42, INK, { gap: 9.8, size: 4.9, names: "▲▶▼◀" }), face(131, 42, INK, { gap: 9.8, size: 4.9 }), [[60, 27, "LT"], [60, 39, "LB"], [108, 27, "RT"], [108, 39, "RB"]].map(([x, y, t]) => [knob(x, y, 4.4, INK), word(x, y, t, 3.4, "#fff")]), knob(84, 26, 4.8, INK), stick(58, 67, {}, 9.4), stick(110, 67, {}, 9.4), [[29, 75], [139, 75], [77, 41], [91, 41]].map(([x, y]) => knob(x, y, 2.9, "#CFCFD6")), [80, 84, 88].map((x, i) => c(x, 52, 0.8, i ? "#77767F" : LED))],
  "m30-wired-xbox": () => [ground(86, 62), cable(27), shell(SIX, "#2D2D33"), c(45, 50, 15.5, "#000", { "fill-opacity": 0.35 }), c(45, 50, 14.4, dish("#3D3C45")), cross(45, 50, "#6A6973", 10.4, 3.6), [["#469A3E", 106, 61, "A"], ["#CF3F3A", 119, 56.5, "B"], ["#55545F", 132, 50.5, "R"], ["#3A74C6", 101.5, 47.5, "X"], ["#D9A520", 114.5, 43, "Y"], ["#55545F", 127.5, 37, "L"]].map(([hex, x, y, t]) => knob(x, y, 5.5, hex, t)), knob(84, 38, 4.2, "#F4F4F6"), dotty(76, 49, 2.1, "#77767F"), dotty(92, 49, 2.1, "#77767F")],

  "ultimate-bluetooth": () => offset("#C23338", { dock: true, cap: "#E45C58", face: DARK, names: NINTENDO }),
  "ultimate-24g": () => offset("#5F42A3", { dock: true, dongle: true, face: COLOURED }),
  "ultimate-wired": () => offset("#36363B", { cable: true, face: COLOURED }),
  "pro-2": () => level("#409A49", { cap: "#34713C", pad: "#27632F", face: "#6CC172", ink: "#17431C" }),
  "pro-2-wired": () => level("#E6E2DA", { cable: true, pad: "#5B5A66", face: "#86406A" }),
  "sn30-pro-plus": () => level("#CBC8C2", { pad: "#4C4B55", face: ["#9485C6", "#6A5A9F", "#6A5A9F", "#9485C6"], shoulders: "#96939E" }),
  "sn30-pro-android": () => level("#34343A", { pill: true, home: "#F4F4F6", face: COLOURED, names: "YBAX" }),

  "arcade-controller-pro": () => arcade("#E0DDD4", "#26262B", { button: "#D94A44", left: "#D94A44", outline: true, rest: true, extra: "#8E3A37", top: [DARK, DARK, "#63C53B", "#E3B62C", "#3A74C6"] }),
  "arcade-controller": () => arcade("#E0DDD4", "#303036", { button: "#CF3F3A", left: "#5D5C67", top: [DARK, DARK, "#63C53B", "#E3B62C", "#3A74C6"] }),
  "arcade-controller-xbox": () => arcade("#2A2A2F", "#1E1E22", { button: "#63C53B", outline: true, extra: "#3E7A26", top: ["#77767F", "#77767F", "#F4F4F6", "#77767F", "#77767F"] }),
  "arcade-stick-xbox": () => arcade("#66666D", "#3A3A41", { button: "#26262B", ball: "#1F1F24", stick: true, top: [STEEL, STEEL, "#F4F4F6", STEEL, STEEL, STEEL] }),
  "arcade-stick": () => arcade("#7340BF", "#38265A", { button: "#A56CEB", stick: true, top: [INK, INK, "#A56CEB", "#A56CEB", "#A56CEB", "#A56CEB"] }),

  "r8-mouse": () => [ground(98, 40), path("M57 86C66 77 102 77 111 86L116 95Q116.6 98 113 98H55Q51.4 98 52 95Z", lit("#A08F74", 0.1, -0.35), trim("#A08F74")), path("M84 9C101 9 107 17 108.5 32L111 60C112.6 80 101 88 84 88C67 88 55.4 80 57 60L59.5 32C61 17 67 9 84 9Z", lit("#CDBB9C", 0.22, -0.26), trim("#CDBB9C")),
    path("M84 12V46M59.4 46C70 50.5 98 50.5 108.6 46", "none", { stroke: "#6E604B", "stroke-width": 0.9 }), line("M64.5 30C66 20 70 15 78 13.5", "#fff", 1.4, { "stroke-opacity": 0.5 }), r(79.8, 19, 8.4, 19, 4.2, "#4A4032"), r(81, 20.5, 6, 16, 3, lit("#33323A", 0.35, -0.3)), [24, 27, 30, 33].map((y) => line(`M82 ${y}H86`, "#8E8D97", 0.6)), pill(80.5, 42, 7, 2.6, "#8E7F66"), [52, 62].map((y) => s("g", { transform: `rotate(4 58 ${y})` }, pill(55.6, y, 4, 8.5, "#CF3F3A"))), c(84, 58, 1.1, LED)],
  "receiver-n64": () => [ground(97, 28), path("M68 26V11Q68 7 72 7H96Q100 7 100 11V26Z", lit("#222227", 0.2, -0.2), { stroke: "#77767F", "stroke-width": 0.6 }), [76, 84, 92].map((x) => [c(x, 16, 2.5, INK), c(x, 16, 1.5, dome("#D9B24A"))]), block(62, 25, 44, 70, 5, "#ABB2B8", 0.25, -0.24), path("M70 36H98C97.5 44 92 47.5 84 47.5C76 47.5 70.5 44 70 36Z", lit("#868E94", -0.2, 0.1)), line("M66 80H102", "#000", 0.6, { "stroke-opacity": 0.3 }), dotty(84, 72, 2.4, "#7D858B"), c(84, 87, 1.3, dome(LED))],
  "receiver-saturn": () => [ground(97, 28), r(64, 7, 40, 24, 2, lit("#47474D", 0.2, -0.2), { stroke: "#77767F", "stroke-width": 0.6 }), r(68, 11, 32, 6, 1, INK), Array.from({ length: 9 }, (_, i) => r(69.6 + i * 3.3, 12, 1.6, 4, 0.3, "#C9A646")), path("M61 27H107Q109 27 109 29V74C109 90 101 95.5 84 95.5C67 95.5 59 90 59 74V29Q59 27 61 27Z", lit("#67686C", 0.2, -0.32), trim("#67686C")), [72, 80, 88, 96].flatMap((x) => [41, 48, 55].map((y) => c(x, y, 1.4, "#26262B"))), pill(69, 71, 30, 8.5, "#4A4B50"), c(84, 88, 1.3, dome("#F0443A"))],
  "receiver-ngc": () => [ground(97, 28), r(71, 3, 10, 14, 2, lit("#CFCED6", 0.2, -0.25), { stroke: "#77767F", "stroke-width": 0.5 }), r(74, 6, 4, 7, 1, INK), r(67, 14, 18, 18, 2, lit("#3A3942", 0.2, -0.2)), path("M62 32Q62 29 65 29H86C95 29 97 21 104 21Q108 21 108 25V90Q108 95 103 95H67Q62 95 62 90Z", lit("#6165B9", 0.22, -0.28), trim("#6165B9")), line("M88 33V91", "#000", 0.7, { "stroke-opacity": 0.35 }), line("M65 33.5H85", "#fff", 0.7, { "stroke-opacity": 0.4 }), dotty(98, 40, 2.6, "#4A4E98"), c(75, 86, 1.3, dome("#F0443A"))],
  "usb-adapter-2": () => bricks("#3A3A41", word(84, 85.5, "2", 8, "#C9C8D0")),
  "usb-adapter": () => bricks("#CB5A33"),
  "joystick-v2-n64": () => [ground(97, 44), path("M50 60H118L126 78V90Q126 94 122 94H46Q42 94 42 90V78Z", lit("#9BA0A7", 0.2, -0.3), trim("#9BA0A7")), [49, 119].map((x) => [c(x, 86, 3, "#4A4E54"), c(x, 86, 1.5, INK)]), r(75, 88, 18, 6, 1, lit("#C9A646")), [78, 82, 86, 90].map((x) => line(`M${x} 89V93`, "#6E5715", 0.7)), c(84, 47, 32, "#000", { "fill-opacity": 0.25 }), c(84, 46, 30, dome("#7B8087", 0.25, -0.35)), path("M84 21L101.7 28.3L109 46L101.7 63.7L84 71L66.3 63.7L59 46L66.3 28.3Z", lit("#3C3F45", -0.2, 0.15)),
    c(84, 47.5, 15.5, "#000", { "fill-opacity": 0.4 }), c(84, 45, 15, dome("#D9DADF")), c(84, 45, 11, dish("#C2C4CA")), [7.5, 4.5].map((n) => c(84, 45, n, "none", { stroke: "#8E9197", "stroke-width": 0.7 }))],
  "modkit-ngc": () => [ground(88, 60), r(24, 23, 120, 64, 5, "#0E3A24"), block(24, 20, 120, 64, 5, "#237A50", 0.12, -0.2), line("M66 40H52V31M66 47H42M66 54H50V72M66 60H57V76M96 40H110V31M96 47H118M96 54H112V70M96 60H104V76M76 70V78M86 70V78", "#D9B24A", 0.9), [[52, 31], [42, 47], [50, 72], [57, 76], [110, 31], [112, 70], [104, 76], [76, 78], [86, 78]].map(([x, y]) => [c(x, y, 1.9, "#D9B24A"), c(x, y, 0.8, "#0E3A24")]), [[31, 27], [137, 27], [31, 77], [137, 77]].map(([x, y]) => [c(x, y, 3.6, "#D9B24A"), c(x, y, 2.2, "#0B2417")]),
    r(65, 35, 32, 36, 1.5, "#000", { "fill-opacity": 0.4 }), block(66, 34, 30, 34, 1.5, "#2A2A30", 0.15, -0.2), c(70.5, 38.5, 1.2, "#66656F"), r(118, 40, 17, 18, 1.2, lit("#CFCED6", 0.2, -0.2), { stroke: "#77767F", "stroke-width": 0.5 }), c(38, 62, 1.6, dome(LED))],
  "cube-2": () => [ground(98, 46), block(40, 24, 10, 46, 2.5, "#A83A36"), block(118, 24, 10, 46, 2.5, "#A83A36"), block(67, 5, 34, 10, 2.5, "#33333A"), r(48, 14, 72, 70, 6, "#8E8A7E"), block(48, 11, 72, 70, 6, "#E0DDD4", 0.35, -0.12), c(84, 46, 29, "#000", { "fill-opacity": 0.16 }), c(84, 46, 27.5, lit("#8E2D2A", 0.1, -0.3)), c(84, 46, 25.5, dome("#CC3F3A", 0.2, -0.3)),
    [22, 18.5, 15, 11.5, 8, 4.5].map((n) => c(84, 46, n, "none", { stroke: "#6E1B1A", "stroke-width": 1, "stroke-dasharray": "1.3 1.1" })), c(84, 46, 1.3, "#6E1B1A"), block(42, 84, 84, 12, 3.5, "#33333A"), c(114, 90, 1.4, dome(LED)), pill(76, 88.5, 16, 3, "#55545F")],
};
/** Colours for each version of the Ultimate 2 Wireless. */
export const controllerLook = (tone) => U2[tone] ?? LIME;
/** The model's own drawing, or null if it doesn't have one. */
export const drawing = (m, tone) => DRAWINGS[m.key] ? s("svg", { viewBox: "0 0 168 104", class: "picture", role: "img", "aria-label": `Drawing of the ${m.name}` }, shaded(() => DRAWINGS[m.key](tone))) : null;
