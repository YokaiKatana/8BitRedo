import assert from "node:assert/strict";
import test from "node:test";
import * as m from "../js/core/macros.js";
import * as p from "../js/core/protocol.js";
import { build, verify } from "../js/core/backup.js";
import { FakeKeyboard, NEXT, VOL } from "./fake.js";

const ok = async () => {}, read = (kb) => new p.RetroKeyboard(kb, { timeout: 20 }).readState();
const set = async (kb, changes, macros, before = ok) => new p.RetroKeyboard(kb, { timeout: 20 }).apply(changes, await read(kb), before, macros);
const bytes = (text) => text.trim().split(/\s+/).map((b) => parseInt(b, 16));
const macro = (position, recipe, name = "Test", repeats = 1) => ({ position, name, repeats, steps: m.compile(recipe) });
const combo = (mods, key) => ({ combo: { mods, key } });

test("messages match recordings of 8BitDo's own app", () => {
  // From findings.txt in paulguy/8-retro-kbd-ctl (MIT). Bytes after a message's stated length are leftovers in the originals.
  const steps = [[0x81, 0x14], [0x0f, 31], [0x81, 0x1a], [0x0f, 62], [1, 0x14], [0x0f, 32], [1, 0x1a], [0x0f, 200]];
  const out = m.writeMessages({ position: 0x14, name: "2", repeats: 0x2000, steps }).map((x) => x.message);
  assert.deepEqual(out[0], bytes("52 74 14 02 00 00 32")); assert.deepEqual(out[1], bytes("52 76 14 01 00 00 19 01 00 20 08 81 14 00 0F 1F 00 81 1A 00 0F 3E 00 01 14 00 0F 20 00 01 1A 00"));
  assert.deepEqual(out[2], bytes("52 76 14 00 19 00 04 0F C8 00"));
  const long = [[0x81, 0x1d], [0x0f, 0x3e], [1, 0x1d], [0x0f, 0x9c], [0x81, 0x1b], [0x0f, 0x3f], [1, 0x1b], [0x0f, 0x177], [0x81, 6], [0x0f, 0x5e], [1, 6], [0x0f, 0xfa], [0x81, 0x19], [0x0f, 0x5d], [1, 0x19], [0x0f, 0x7d], [0x81, 5], [0x0f, 0x3f], [1, 5], [0x0f, 0x1f4]];
  const three = m.writeMessages({ position: 0x1a, name: "3", repeats: 0x11, steps: long }).slice(1);
  assert.deepEqual(three.map((x) => x.answered), [false, false, true]);
  assert.deepEqual(three[1].message, bytes("52 76 1A 01 19 00 18 0F 77 01 81 06 00 0F 5E 00 01 06 00 0F FA 00 81 19 00 0F 5D 00 01 19 00"));
  assert.deepEqual(three[2].message, bytes("52 76 1A 00 31 00 10 0F 7D 00 81 05 00 0F 3F 00 01 05 00 0F F4 01"));
  assert.deepEqual(m.deleteMessage(0x6c), bytes("52 77 6C C8"));
  const short = m.writeMessages(macro(0x6f, [combo([0xe0], 6)])); assert.equal(short.length, 2); assert.equal(short[1].message[6], 0x1a);
});
test("a one-modifier shortcut is an ordinary setting", async () => {
  const kb = new FakeKeyboard(), copy = p.chord(0xe0, 6); assert.equal(p.decodeAction(copy).name, "Ctrl + C"); assert.equal(p.decodeAction(p.chord(0xe6, 6)).name, "Right Alt + C");
  const s = await set(kb, [p.change(0x6f, copy)]); assert.deepEqual([...kb.maps.get(0x6f)], [7, 0xe0, 6]); assert.equal(s.mappings.find((x) => x.position === 0x6f).action.name, "Ctrl + C");
  assert.throws(() => p.change(0x6f, [7, 0x50, 6])); assert.throws(() => p.change(0x6f, [7, 0xe0, 0xe1])); assert.throws(() => p.change(0x6f, [7, 0xe0, 6, 1]));
});
test("macros of every length survive the trip", async () => {
  for (const n of [1, 2, 3, 7, 8, 9, 15, 16, 17, 30, 66]) {
    const kb = new FakeKeyboard(), want = macro(0x71, [{ text: "a".repeat(n) }], "日本", 3), s = await set(kb, [], [want]);
    assert.deepEqual(s.macros, [want], `${n} letters`); assert.equal(kb.busy, false);
  }
});
test("a macro replaces what the button did, and the other way round", async () => {
  const kb = new FakeKeyboard(); kb.maps.set(0x6f, VOL); const one = macro(0x6f, [combo([0xe0, 0xe1], 0x17)]);
  let s = await set(kb, [p.change(0x6f, p.NOTHING)], [one]); assert(!kb.maps.has(0x6f)); assert.deepEqual(s.macros, [one]);
  s = await set(kb, [p.change(0x6f, NEXT)]); assert.deepEqual(s.macros, []); assert.deepEqual([...kb.maps.get(0x6f)], NEXT);
});
test("other macros are never touched", async () => {
  const kb = new FakeKeyboard(), a = macro(0x6f, [{ text: "hi" }]), b = macro(0x71, [{ text: "yo" }]); await set(kb, [], [a]); kb.sent = [];
  const s = await set(kb, [], [a, b]); assert.deepEqual(s.macros, [a, b]); assert(!kb.sent.some((r) => r[1] === 0x77 || (r[1] === 0x74 && r[2] === 0x6f)));
  await set(kb, [p.change(0x6c, VOL)]); assert.equal(kb.macros.size, 2);
});
test("backups and profiles bring macros back", async () => {
  const kb = new FakeKeyboard(), one = macro(0x6f, [combo([0xe0], 6), { wait: 100 }, combo([0xe0], 0x19)], "Copy paste", 2), before = await set(kb, [], [one]);
  const body = JSON.parse(JSON.stringify(await build(before, { usb_id: "x" }, { version: "t" }))), saved = await verify(body); assert.deepEqual(saved.macros, [one]); assert(body.covers.some((c) => /Macros/.test(c)));
  body.macros[0].repeats = 9; await assert.rejects(verify(body), /changed or damaged/);
  const load = async (profile) => new p.RetroKeyboard(kb, { timeout: 20 }).loadProfile(profile, await read(kb), ok);
  await load({ name: "Blank", keys: [], macros: [] }); assert.equal(kb.macros.size, 0);
  await load(p.profileOf(saved)); assert.deepEqual((await read(kb)).macros, [one]); assert(p.sameKeys(p.profileOf(await read(kb)), p.profileOf(saved)));
  await load({ name: "Old", keys: [] }); assert.equal(kb.macros.size, 1, "a profile saved before macros leaves them be");
  await load({ name: "Old", keys: [[0x6f, "0c e9 00"]] }); assert.equal(kb.macros.size, 0, "unless the button now does something else");
});
test("a keyboard that won't list macros still works, and gets none", async () => {
  const kb = new FakeKeyboard(); kb.noMacros = true; const s = await read(kb); assert.equal(s.macros, null); assert(s.complete);
  await set(kb, [p.change(0x6f, VOL)]); await assert.rejects(set(kb, [], [macro(0x6f, [{ text: "a" }])]), /couldn't read this keyboard's macros/); assert(!kb.sent.some((r) => r[1] === 0x74 || r[1] === 0x77));
  const body = await build(s, { usb_id: "x" }, { version: "t" }); assert(body.not_covered.includes("Macros")); assert.equal((await verify(body)).macros, null);
});
test("problems stop it before or straight after", async () => {
  let kb = new FakeKeyboard(); await assert.rejects(set(kb, [], [macro(0x6f, [{ text: "a" }])], async () => { throw new Error("full"); })); assert.equal(kb.macros.size, 0);
  kb = new FakeKeyboard(); kb.badMacro = true; await assert.rejects(set(kb, [], [macro(0x6f, [{ text: "abc" }])]), /read-back/); assert.equal(kb.busy, false);
  kb = new FakeKeyboard(); const old = await read(kb); await set(kb, [], [macro(0x6f, [{ text: "a" }])]); await assert.rejects(new p.RetroKeyboard(kb).apply([p.change(0x6c, VOL)], old, ok), /changed since/);
  kb = new FakeKeyboard(); kb.macros.set(0x6f, { name: [0, 65], body: [1, 1, 0, 1, 0x55, 1, 0] }); await assert.rejects(set(kb, [p.change(0x6f, VOL)]), /left it alone/); assert.equal(kb.macros.size, 1); await set(kb, [p.change(0x6c, VOL)]);
  kb = new FakeKeyboard(); await assert.rejects(set(kb, [], [0x6c, 0x6d, 0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74].map((k) => macro(k, [{ text: "a" }]))), /up to 8/);
});
test("recipes refuse what can't work", () => {
  assert.deepEqual(m.compile([combo([0xe0, 0xe1], 0x17)]), [[0x83, 0xe0], [0x83, 0xe1], [0x81, 0x17], [0x0f, 20], [1, 0x17], [3, 0xe1], [3, 0xe0]]);
  assert.throws(() => m.compile([]), /Add something/); assert.throws(() => m.compile([{ text: 'a"' }]), /layouts/); assert.throws(() => m.compile([{ text: "£" }]), /layouts/); assert.throws(() => m.compile([{ wait: 0 }])); assert.throws(() => m.compile([{ text: "a".repeat(67) }]), /too long/); assert.throws(() => m.compile([combo([0xe0, 0xe0], 4)]));
  const good = macro(0x6f, [{ text: "a" }]); m.check(good); for (const bad of [{ name: "" }, { name: "x".repeat(15) }, { repeats: 0 }, { steps: [] }, { steps: [[0x81, 4]] }, { steps: [[0x99, 4]] }, { position: 0xff }]) assert.throws(() => m.check({ ...good, ...bad }), undefined, JSON.stringify(bad));
  assert.equal(m.describeSteps(m.compile([combo([0xe0], 6), { wait: 100 }, combo([0xe0, 0xe1], 0x19)])), "Ctrl + C, wait 100 ms, Ctrl + Shift + V");
});
