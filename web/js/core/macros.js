// Macros: key presses played back by the keyboard itself. See docs/protocol.md for the message layout.
import { KEYBOARD_ACTIONS, MODIFIERS } from "../data/keys.js";
import { DeviceError, hex } from "./errors.js";

export const DOWN = 0x81, UP = 0x01, MOD_DOWN = 0x83, MOD_UP = 0x03, WAIT = 0x0f;
const KINDS = new Set([DOWN, UP, MOD_DOWN, MOD_UP, WAIT]);
export const MAX_STEPS = 200, MAX_MACROS = 8, MAX_REPEATS = 50, NAME_MAX = 14;
const HOLD = 20;                                       // ms, so programs notice each press

/** Left-hand modifiers in the order people say them. */
export const MODS = { 0xe0: "Ctrl", 0xe1: "Shift", 0xe2: "Alt", 0xe3: "Super" };
export const modName = (code) => MODS[code] ?? MODIFIERS[code];
export const comboName = (mods, key) => [...mods.map(modName), KEYBOARD_ACTIONS[key] ?? `key 0x${key.toString(16)}`].join(" + ");

// ---- recipes: what a person builds ---------------------------------------
// { combo: { mods: [codes], key } } or { text } or { wait: ms }
const PLAIN = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((c, i) => [c, 4 + i]).concat([..."1234567890"].map((c, i) => [c, 0x1e + i]),
  [[" ", 0x2c], ["-", 0x2d], ["=", 0x2e], ["[", 0x2f], ["]", 0x30], [";", 0x33], ["'", 0x34], [",", 0x36], [".", 0x37], ["/", 0x38], ["\n", 0x28], ["\t", 0x2b]]));
// Only symbols that sit in the same place on UK and US layouts. The keyboard sends positions, not letters.
const SHIFTED = Object.fromEntries([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c, i) => [c, 4 + i]).concat([["!", 0x1e], ["$", 0x21], ["%", 0x22], ["^", 0x23], ["&", 0x24], ["*", 0x25], ["(", 0x26], [")", 0x27],
  ["_", 0x2d], ["+", 0x2e], ["{", 0x2f], ["}", 0x30], [":", 0x33], ["<", 0x36], [">", 0x37], ["?", 0x38]]));

export function textProblem(text) {
  const odd = [...new Set([...text].filter((c) => !(c in PLAIN) && !(c in SHIFTED)))];
  return odd.length ? `The keyboard can't type ${odd.join(" ")} reliably, because it moves between layouts.` : "";
}
export function compile(recipe) {
  const out = [];
  recipe.forEach((item, i) => {
    if (i && item.wait === undefined && recipe[i - 1].wait === undefined) out.push([WAIT, HOLD]);
    if (item.wait !== undefined) {
      if (!Number.isInteger(item.wait) || item.wait < 1 || item.wait > 60000) throw new DeviceError("A wait has to be between 1 and 60,000 milliseconds.");
      out.push([WAIT, item.wait]);
    } else if (item.combo) {
      const { mods, key } = item.combo;
      if (!(key in KEYBOARD_ACTIONS) || mods.some((m) => !(m in MODIFIERS)) || new Set(mods).size !== mods.length) throw new DeviceError("That shortcut has a key I don't know.");
      out.push(...mods.map((m) => [MOD_DOWN, m]), [DOWN, key], [WAIT, HOLD], [UP, key], ...[...mods].reverse().map((m) => [MOD_UP, m]));
    } else if (item.text) {
      const problem = textProblem(item.text);
      if (problem) throw new DeviceError(problem);
      for (const c of item.text) {
        const shift = c in SHIFTED, key = shift ? SHIFTED[c] : PLAIN[c];
        if (shift) out.push([MOD_DOWN, 0xe1]);
        out.push([DOWN, key], [WAIT, 10], [UP, key]);
        if (shift) out.push([MOD_UP, 0xe1]);
      }
    } else throw new DeviceError("That macro has an empty step.");
  });
  if (!out.length) throw new DeviceError("Add something for the macro to do first.");
  if (out.length > MAX_STEPS) throw new DeviceError(`That's too long. It needs ${out.length} steps and the limit is ${MAX_STEPS}. Typed text uses 3 to 5 steps a letter.`);
  return out;
}
export const itemName = (item) => (item.wait !== undefined ? `Wait ${item.wait} ms` : item.text ? `Type "${item.text}"` : comboName(item.combo.mods, item.combo.key));

/** Describes stored steps, for macros made elsewhere. */
export function describeSteps(steps) {
  const parts = [], held = [];
  for (const [kind, value] of steps) {
    if (kind === MOD_DOWN) held.push(value);
    else if (kind === MOD_UP) held.splice(held.indexOf(value) >>> 0, 1);
    else if (kind === DOWN) parts.push(comboName(held, value));
    else if (kind === WAIT && value >= 50) parts.push(`wait ${value} ms`);
  }
  return parts.join(", ") || "Nothing";
}

// ---- checks --------------------------------------------------------------
/** Throws unless every step is understood, nothing is left held down, and it all fits. */
export function check({ position, name, repeats, steps }) {
  if (!Number.isInteger(position) || position < 4 || position > 0x75) throw new DeviceError("That button can't hold a macro.");
  if (typeof name !== "string" || !name.trim() || name.length > NAME_MAX || /\p{C}/u.test(name)) throw new DeviceError(`Give the macro a name of up to ${NAME_MAX} characters.`);
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 0xffff) throw new DeviceError("That macro's repeat count isn't one I can set.");
  if (!steps.length || steps.length > MAX_STEPS) throw new DeviceError(`A macro can have up to ${MAX_STEPS} steps.`);
  const held = new Set();
  for (const [kind, value] of steps) {
    if (!KINDS.has(kind) || !Number.isInteger(value) || value < 0 || value > (kind === WAIT ? 0xffff : 0xff)) throw new DeviceError("That macro has a step I don't understand.");
    if (kind === DOWN || kind === MOD_DOWN) held.add(value);
    if (kind === UP || kind === MOD_UP) held.delete(value);
  }
  if (held.size) throw new DeviceError("That macro would leave a key held down.");
}
export const sameMacro = (a, b) => a.position === b.position && a.name === b.name && a.repeats === b.repeats && JSON.stringify(a.steps) === JSON.stringify(b.steps);
export const sameMacros = (a, b) => a.length === b.length && a.every((m) => b.some((n) => sameMacro(m, n)));

// ---- messages ------------------------------------------------------------
const OUT = 0x52, FIRST = 25, NEXT = 24, ROOM = 26;
/** Name, then the steps in pieces. Laid out exactly as recorded from 8BitDo's own app. */
export function writeMessages(macro) {
  check(macro);
  const { position, name, repeats, steps } = macro;
  const letters = Array.from({ length: name.length }, (_, i) => [name.charCodeAt(i) >> 8, name.charCodeAt(i) & 0xff]).flat();
  const body = [0x01, repeats & 0xff, repeats >> 8, steps.length, ...steps.flatMap(([kind, value]) => [kind, value & 0xff, value >> 8])];
  const out = [{ message: [OUT, 0x74, position, letters.length, 0, ...letters], answered: true }];
  if (body.length < ROOM) return [...out, { message: [OUT, 0x76, position, 0, 0, 0, ROOM, ...body], answered: true }];
  for (let at = 0; at < body.length;) {
    const size = at ? NEXT : FIRST, piece = body.slice(at, at + size), more = at + size < body.length;
    out.push({ message: [OUT, 0x76, position, more ? 1 : 0, at & 0xff, at >> 8, more ? size : Math.ceil(piece.length / 4) * 4, ...piece], answered: !more });
    at += size;
  }
  return out;
}
export const deleteMessage = (position) => [OUT, 0x77, position, 0xc8];

/** Keys that hold a macro, from one list report. */
export function parseList(report) {
  const out = [];
  for (let i = 2; i < 30 && report[i]; i += 4) out.push(report[i]);
  return out;
}
export function parseMacroName(report, position) {
  if (report[2] !== position) throw new DeviceError("The keyboard answered about a different macro.");
  const length = report[3] | (report[4] << 8);
  if (length % 2 || length > 28) throw new DeviceError("I couldn't read a macro's name.");
  return new TextDecoder("utf-16be").decode(report.subarray(5, 5 + length)).replace(/\0+$/, "");
}
/** Adds one report to what's arrived so far. Returns true when it's all here. */
export function collect(body, report, position) {
  const at = report[4] | (report[5] << 8), size = report[6];
  if (report[2] !== position || at !== body.length || !size || size > ROOM) throw new DeviceError(`I couldn't read a macro (${hex(report.subarray(1, 8))}).`);
  body.push(...report.subarray(7, 7 + size));
  if (body.length > 4 + 3 * 255 + ROOM) throw new DeviceError("A macro never ended.");
  return report[3] === 0;
}
export function parseSteps(body) {
  const count = body[3];
  if (body.length < 4 + 3 * count) throw new DeviceError("A macro arrived incomplete.");
  return { repeats: body[1] | (body[2] << 8), steps: Array.from({ length: count }, (_, i) => [body[4 + 3 * i], body[5 + 3 * i] | (body[6 + 3 * i] << 8)]) };
}
