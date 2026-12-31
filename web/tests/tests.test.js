import assert from "node:assert/strict";
import test from "node:test";
import { lit, usageOf } from "../js/core/keytest.js";
import { pickPad, readPad, sources } from "../js/core/padtest.js";
import { NORMAL } from "../js/core/ultimate2.js";
import { encodeAction, hex } from "../js/core/protocol.js";
import { LAYOUT } from "../js/data/keys.js";

const KEYS = new Set(LAYOUT.map((k) => k[3])), raw = (...a) => hex(encodeAction(...a));
test("every ordinary key on the picture can be tested", () => {
  const codes = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `Key${c}`).concat([..."0123456789"].map((d) => `Digit${d}`), Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
    "Enter Escape Backspace Tab Space Minus Equal BracketLeft BracketRight Backslash Semicolon Quote Backquote Comma Period Slash CapsLock PrintScreen ScrollLock Pause Insert Home PageUp Delete End PageDown ArrowRight ArrowLeft ArrowDown ArrowUp ControlLeft ShiftLeft AltLeft MetaLeft ControlRight ShiftRight AltRight".split(" "));
  const found = codes.flatMap((c) => lit(c, KEYS, new Map())); assert.equal(new Set(found).size, codes.length);
  assert.deepEqual([...KEYS].filter((k) => !found.includes(k)), [0x6c, 0x6d]);          // the small B and A keys need a job first
  assert.equal(usageOf("KeyA"), 4); assert.equal(usageOf("F12"), 0x45); assert.equal(usageOf("Digit0"), 0x27); assert.equal(usageOf("Nope"), null);
});
test("custom keys light the button that was pressed", () => {
  assert.deepEqual(lit("AudioVolumeUp", KEYS, new Map([[0x6f, raw(0x0c, 0xe9)]])), [0x6f]);
  assert.deepEqual(lit("F13", KEYS, new Map([[0x6c, raw(0x07, 0x68)]])), [0x6c]);
  assert.deepEqual(lit("KeyB", KEYS, new Map([[0x04, raw(0x07, 0x05)]])), [0x05]);
  assert.deepEqual(lit("KeyA", KEYS, new Map([[0x04, raw(0x07, 0x05)]])), []); assert.deepEqual(lit("MediaPlayPause", KEYS, new Map()), []);
});
const pad = (over) => ({ connected: true, id: "8BitDo (Vendor: 2dc8 Product: 310b)", mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...over });
test("reads both ways Linux can describe the controller", () => {
  const a = pad(); a.buttons[0] = { pressed: true, value: 1 }; a.buttons[7] = { pressed: true, value: 0.5 }; a.axes = [0.5, 0, 0, -1];
  let r = readPad(a); assert.deepEqual([...r.down], ["A", "RT"]); assert.equal(r.rt, 0.5); assert.deepEqual(r.right, [0, -1]);
  const b = pad({ mapping: "", axes: [0, 0, 1, 0.25, 0, -1, -1, 1], buttons: Array.from({ length: 11 }, (_, i) => ({ pressed: i === 8, value: 0 })) });
  r = readPad(b); assert.deepEqual([...r.down].sort(), ["Down", "Home", "LT", "Left"]); assert.equal(r.rt, 0); assert.deepEqual(r.right, [0.25, 0]);
  assert.equal(readPad(pad({ mapping: "", axes: [0] })), null); assert.equal(pickPad([null, pad({ id: "Other pad" })]), null); assert(pickPad([null, a]));
});
test("a paddle with a job lights up with the button it copies", () => {
  assert.deepEqual(sources("A", { ...NORMAL, PL: 0x2000 }, NORMAL), ["A", "PL"]); assert.deepEqual(sources("A", { ...NORMAL, A: 0x1000 }, NORMAL), []); assert.deepEqual(sources("B", { ...NORMAL, A: 0x1000 }, NORMAL), ["B", "A"]);
});
test("reads the Bluetooth order too", () => {
  const b = pad({ mapping: "", axes: [0, 0, 0.5, 0, -1, 1, 0, -1], buttons: Array.from({ length: 15 }, (_, i) => ({ pressed: [2, 12].includes(i), value: 0 })) }), r = readPad(b);
  assert.deepEqual([...r.down].sort(), ["Home", "LT", "PR", "Up"]); assert.deepEqual(r.right, [0.5, 0]);
});
test("the secret code needs every press, in order, without dawdling", async () => {
  const { secret } = await import("../js/core/secret.js"), code = ["Up", "Up", "Down", "Down", "Left", "Right", "Left", "Right", "B", "A"];
  const run = (list, gap = 200) => { const s = secret(); let t = 0; return list.map((k) => s(k, t += gap)).at(-1); };
  assert.equal(run(code), true); assert.equal(run(["A", "Up", ...code]), true); assert.equal(run(code.slice(1)), false); assert.equal(run([...code.slice(0, 9), "X", "A"]), false); assert.equal(run(code, 3000), false); assert.equal(run([...code, "A"]), false);
});
