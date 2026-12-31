import assert from "node:assert/strict";
import test from "node:test";
import * as u from "../js/core/ultimate2.js";
import { FakePad } from "./fakepad.js";

const ok = async () => {};
const read = (pad) => new u.Ultimate2(pad, { timeout: 10 }).read();
const save = async (pad, change, theme = null, before = ok) => { const now = await read(pad); return new u.Ultimate2(pad, { timeout: 10 }).save({ block: change(now.block), theme }, now, before); };
const wrote = (pad) => pad.sent.some((r) => [1, 6, 7, 0x40].includes(r[2]) && r[3] === 0);

test("checksum matches the published kind", () => assert.equal(u.crc16(new TextEncoder().encode("123456789")), 0x4b37));
test("reads an untouched controller", async () => {
  const s = await read(new FakePad()); assert.equal(s.firmware, 1.1); assert.equal(s.theme, 2); assert.equal(u.activeProfile(s.block), null); assert(u.editable(s.block));
  const p = u.profile(s.block, 0); assert.equal(p.on, false); assert.deepEqual(p.buttons, u.NORMAL); assert.deepEqual(p.sticks, [17, 128, 17, 128]);
});
test("a fresh profile matches the one other tools write", async () => {
  // From 8bitdo-ultimate2-linux's own test data (MIT): profile 1 called "Demo" on blank settings.
  const b = u.setUp((await read(new FakePad())).block, 0, "Demo"), at = (o, n) => Buffer.from(b.subarray(o, o + n)).toString("hex");
  assert.equal(at(0, 4), "11092020"); assert.equal(at(20, 12), "00440065006d006f00000000"); assert.equal(at(116, 12), "110920200000803f0000803f");
  assert.equal(at(152, 8), "1109202011801180"); assert.equal(at(176, 8), "1109202000ff00ff"); assert.equal(at(200, 8), "1109202000000000");
  assert.equal(at(224, 92), "1109202000200000001000001000000020000000000400000008000000400000008000000200000004000000080000000100000000000100000002000002000000010000800000004000000000000000000000000000000000000000");
  assert.equal(at(1148, 8), "1109202001640164"); assert.equal(at(1172, 4), "00001920"); assert.equal(at(1208, 12), "1109202032002600504e0800"); assert.equal(at(1244, 13), "110920200062cc000000cc0007"); assert.equal(at(1292, 8), "1109202000327e00");
  assert(b.subarray(316, 408).every((x) => x === 0xff), "other profiles untouched");
});
test("saves, commits and reads back", async () => {
  const pad = new FakePad(); let backedUp = false;
  const s = await save(pad, (b) => u.edit(u.setUp(b, 0, "Games"), 0, "button", 0x2000, "PL"), 4, async () => { backedUp = true; assert(!wrote(pad)); });
  assert(backedUp); assert.equal(pad.commits, 1); assert(pad.reports); assert.equal(pad.theme, 4); assert.equal(u.functionName(u.profile(s.block, 0).buttons.PL), "A");
  const crc = new DataView(pad.saved.buffer).getUint32(12, true); assert(crc <= 0xffff);
});
test("copes with lost messages", async () => {
  const pad = new FakePad(); pad.lossy = 7; await save(pad, (b) => u.setUp(b, 2, "Lossy")); assert.equal(u.profile(pad.saved, 2).name, "Lossy");
});
test("no backup means no write", async () => {
  const pad = new FakePad(); await assert.rejects(save(pad, (b) => u.setUp(b, 0, "X"), null, async () => { throw new Error("full"); })); assert(!wrote(pad));
});
test("failures are caught and controls handed back", async () => {
  let pad = new FakePad(); pad.stall = true; await assert.rejects(save(pad, (b) => u.setUp(b, 0, "X")), /Nothing was saved/); assert.equal(pad.commits, 0); assert(pad.reports);
  pad = new FakePad(); pad.stubborn = true; await assert.rejects(save(pad, (b) => u.setUp(b, 0, "X")), /read-back/);
  pad = new FakePad(); pad.asleep = true; await assert.rejects(read(pad), /didn't answer/);
});
test("refuses stale views, other modes and macro changes", async () => {
  const pad = new FakePad(), old = await read(pad); pad.ram[120] = 1;
  await assert.rejects(new u.Ultimate2(pad, { timeout: 10 }).save({ block: u.setUp(old.block, 0, "X"), theme: null }, old, ok), /changed since/);
  const other = new FakePad(); other.ram[16] = 1; await assert.rejects(save(other, (b) => u.setUp(b, 0, "X")), /Xbox/);
  const m = new FakePad(); await save(m, (b) => u.setUp(b, 0, "X")); await assert.rejects(save(m, (b) => { const c = b.slice(); c[510] = 9; return c; }), /macros/);
});
test("the profile button doesn't count as a change", async () => {
  const pad = new FakePad(), old = await read(pad); pad.ram[18] = 1;
  const s = await new u.Ultimate2(pad, { timeout: 10 }).save({ block: u.setUp(old.block, 1, "Two"), theme: null }, old, ok); assert.equal(u.activeProfile(s.block), 1);
});
test("unknown settings survive edits", async () => {
  const pad = new FakePad(); await save(pad, (b) => u.setUp(b, 0, "Keep"));
  new DataView(pad.ram.buffer).setUint32(204, 0x8000 | 0x40000000, true); pad.ram[1180] = 77;
  await save(pad, (b) => u.edit(b, 0, "switch", true, 0x10));
  assert.equal(new DataView(pad.saved.buffer).getUint32(204, true), 0x40008010); assert.equal(pad.saved[1180], 77);
});
test("bad edits are refused", () => {
  const b = u.setUp(new FakePad().ram, 0, "A");
  for (const a of [[0, "sticks", 129, 0], [0, "sticks", 128, 0], [0, "triggers", 0, 1], [0, "button", 0x99, "A"], [0, "button", 0x2000, "Q"], [3, "name", "x"], [0, "name", ""], [0, "name", "x".repeat(17)], [0, "glow", "red"], [0, "speed", 0], [0, "mine", "#ffffff", 24], [0, "crc", 1]]) assert.throws(() => u.edit(b, ...a), undefined, a.join());
});
test("the review lists what changes", () => {
  const a = u.setUp(new FakePad().ram, 0, "A"); let b = u.edit(a, 0, "button", 0, "Star"); b = u.edit(b, 0, "rumble", 50, 1); b = u.edit(b, 0, "sticks", 0, 0); b = u.edit(b, 0, "mine", "#123456", 3); b = u.edit(b, 0, "name", "日本");
  assert.deepEqual(u.differences(a, b), ['Profile 1: renamed to "日本"', "Profile 1: Star button is now Nothing", "Profile 1: Left stick starts at 0%", "Profile 1: Right vibration 50%", "Profile 1: My colours"]);
  assert.deepEqual(u.differences(a, a), []); assert.equal(u.functionName(0x3000), "B + A"); assert.match(u.functionName(0x99999999), /Unrecognised/);
});
test("backups round trip and restore, leaving macros alone", async () => {
  const pad = new FakePad(); const first = await save(pad, (b) => u.setUp(b, 0, "Before"), 3), body = JSON.parse(JSON.stringify(await u.buildBackup(first, { usb_id: "2dc8:310b" }, "t")));
  const saved = await u.verifyBackup(body); assert(u.sameSettings(saved.block, first.block)); await assert.rejects(u.verifyBackup({ ...body, theme: 5 }), /changed or damaged/);
  await save(pad, (b) => u.edit(u.edit(b, 0, "name", "After"), 0, "button", 0, "A"), 5); pad.ram[700] = 42;
  await save(pad, (b) => u.restoreOver(b, saved.block), saved.theme); assert.equal(u.profile(pad.saved, 0).name, "Before"); assert.equal(pad.theme, 3); assert.equal(pad.saved[700], 42);
});
test("turning a profile off shows in the review", () => {
  const off = new FakePad().ram, onNow = u.setUp(off, 0, "A"); assert.deepEqual(u.differences(onNow, u.restoreOver(onNow, off)), ["Profile 1: turned off"]);
});
test("live lights send only that style's colours and never store them", async () => {
  const pad = new FakePad(), now = await save(pad, (b) => u.setUp(b, 1, "Lit")), c = new u.Ultimate2(pad, { timeout: 10 }), stored = pad.saved.slice(), commits = pad.commits;
  pad.sent = []; let wanted = now.block; for (let i = 0; i < 24; i++) wanted = u.edit(wanted, 1, "mine", "#00ff00", i);
  wanted = u.edit(wanted, 1, "button", 0, "A");                       // an unsaved button change must not leak out
  await c.showLights(1, { block: wanted, theme: 4 });
  assert.equal(pad.commits, commits); assert.deepEqual(pad.saved, stored); assert.equal(pad.theme, 4); assert(pad.reports);
  assert.equal(u.profile(pad.ram, 1).mine[23], "#00ff00"); assert.equal(u.profile(pad.ram, 1).buttons.A, 0x2000);
  const writes = pad.sent.filter((r) => r[2] === 1).map((r) => [r[14] | (r[15] << 8), r[6]]); assert(writes.every(([at, n]) => at >= 1392 && at + n <= 1492));
  await c.showLights(1, { block: now.block, theme: 4 }); await c.showLights(1, { block: now.block, theme: 2 }); assert(u.sameSettings(pad.ram, now.block)); assert.equal(pad.theme, 2);
  await assert.rejects(c.showLights(1, { block: wanted, theme: 9 }));
  assert(u.sameLights({ block: wanted, theme: 5 }, { block: now.block, theme: 5 }, 1)); assert(!u.sameLights({ block: wanted, theme: 4 }, { block: now.block, theme: 4 }, 1));
});
test("copies a profile without touching the others or the recordings", async () => {
  const start = (await read(new FakePad())).block;
  let b = u.edit(u.edit(u.edit(u.setUp(start, 0, "Racing"), 0, "button", 0x2000, "PL"), 0, "mine", "#123456", 5), 0, "sticks", 30, 0);
  assert.throws(() => u.copyProfile(b, 1, 2), /isn't set up/); assert.throws(() => u.copyProfile(b, 0, 0), /different/);
  const c = u.copyProfile(b, 0, 2); assert.deepEqual(u.profile(c, 2), u.profile(b, 0)); assert.deepEqual(u.profile(c, 0), u.profile(b, 0)); assert(!u.profile(c, 1).on);
  b = u.setUp(c, 1, "Shooter"); b.fill(7, 500 + 216 + 60, 500 + 216 + 100); const d = u.copyProfile(b, 2, 1);
  assert.equal(u.profile(d, 1).name, "Racing"); assert.deepEqual(d.subarray(500, 1148), b.subarray(500, 1148));
  new DataView(b.buffer).setUint32(224 + 4, 0x12340000, true); assert.equal(u.profile(u.copyProfile(b, 0, 1), 1).buttons.A, u.NORMAL.A);
  const pad = new FakePad(); await save(pad, () => c); assert.equal(u.profile(pad.saved, 2).name, "Racing");
});
